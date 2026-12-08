//! Discovery and bounded reading of the committed Capy setup file.
//!
//! The CLI hands over one target path. It names either a repository root directory or
//! a direct path ending in `.capy/setup.json` beneath an existing root. This module
//! resolves that target, validates the root, and reads `setup.json`.
//!
//! The `.capy` component and `setup.json` must be real entries of the repository: a
//! symlinked `.capy` directory or setup file is rejected, and the opened file must
//! still be the one that was inspected. That catches the ordinary mistakes a stable
//! checkout contains, such as a configuration file linked in from elsewhere. It is not
//! a security boundary: a repository changed concurrently with the read, including by
//! swapping a real entry for a link between the checks, is outside what this module
//! promises.
//!
//! `Ok(None)` means the root is valid and no setup file exists. Every other failure is
//! an error, because a bad target or an unreadable setup file is an operational
//! problem rather than a validation finding: a target of neither shape, a missing
//! root, a linked `.capy` or `setup.json`, a path component of the wrong type, a
//! directory or FIFO where a file belongs, invalid UTF-8, or content above the 1 MiB
//! bound.
//!
//! Errors keep the I/O error kind and a static description. Errors raised here never
//! repeat the untrusted target text, and the file contents are never reported.

use std::ffi::OsStr;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

const SETUP_DIR: &str = ".capy";
const SETUP_FILE: &str = "setup.json";
const MAX_SETUP_BYTES: u64 = 1024 * 1024;

/// Reads the setup file for `path`, which is a repository root or a direct
/// `.capy/setup.json` path beneath one.
///
/// An explicitly passed root may itself be a symlink to the repository directory, but
/// the `.capy` component and `setup.json` beneath it must be real entries.
pub(crate) fn read_setup(path: &Path) -> io::Result<Option<String>> {
    let root = repository_root(path)?;
    read_setup_beneath(&root)
}

/// Resolves the target to a validated repository root directory.
///
/// A path whose last two components are `.capy/setup.json` is a direct path, and the
/// directory before them is the root; otherwise the target is the root itself. The
/// direct-path shape wins when both would apply, so a target that has that literal
/// shape is never silently treated as a directory.
fn repository_root(path: &Path) -> io::Result<PathBuf> {
    if path.as_os_str().is_empty() {
        return Err(invalid("target path is empty"));
    }

    let root = direct_path_root(path).unwrap_or_else(|| path.to_path_buf());
    let metadata = fs::metadata(&root).map_err(|error| match error.kind() {
        io::ErrorKind::NotFound => invalid("repository root does not exist"),
        io::ErrorKind::NotADirectory => {
            invalid("a repository root path component is not a directory")
        }
        _ => io::Error::new(error.kind(), "cannot inspect repository root"),
    })?;
    if !metadata.is_dir() {
        return Err(invalid(
            "target is neither a directory nor a .capy/setup.json path",
        ));
    }

    Ok(root)
}

/// Returns the root implied by a `.../.capy/setup.json` target.
///
/// A relative direct path such as `.capy/setup.json` implies the current directory,
/// so an empty parent becomes `.` instead of an empty path.
fn direct_path_root(path: &Path) -> Option<PathBuf> {
    if path.file_name()? != OsStr::new(SETUP_FILE) {
        return None;
    }

    let setup_dir = path.parent()?;
    if setup_dir.file_name()? != OsStr::new(SETUP_DIR) {
        return None;
    }

    let root = setup_dir.parent().unwrap_or_else(|| Path::new(""));
    Some(if root.as_os_str().is_empty() {
        PathBuf::from(".")
    } else {
        root.to_path_buf()
    })
}

/// Reads `setup.json` from a root whose metadata already reports a directory.
fn read_setup_beneath(root: &Path) -> io::Result<Option<String>> {
    let setup_dir = root.join(SETUP_DIR);
    let Some(dir_metadata) =
        symlink_metadata_or_absent(&setup_dir, "cannot inspect .capy path component")?
    else {
        return Ok(None);
    };
    if dir_metadata.file_type().is_symlink() {
        return Err(invalid(".capy path component is a symlink"));
    }
    if !dir_metadata.is_dir() {
        return Err(invalid(".capy path component is not a directory"));
    }

    let setup_path = setup_dir.join(SETUP_FILE);
    let Some(file_metadata) =
        symlink_metadata_or_absent(&setup_path, "cannot inspect setup file path")?
    else {
        return Ok(None);
    };
    let file_type = file_metadata.file_type();
    if file_type.is_symlink() {
        return Err(invalid("setup path is a symlink"));
    }
    if !file_type.is_file() {
        return Err(invalid("setup path is not a regular file"));
    }
    if file_metadata.len() > MAX_SETUP_BYTES {
        return Err(too_large());
    }

    let file = fs::File::open(&setup_path)
        .map_err(|error| io::Error::new(error.kind(), "cannot open setup file"))?;
    let opened = file
        .metadata()
        .map_err(|error| io::Error::new(error.kind(), "cannot inspect setup file"))?;
    if !opened.is_file() {
        return Err(invalid("setup path is not a regular file"));
    }
    if !same_file(&file_metadata, &opened) {
        return Err(invalid("setup file changed while being inspected"));
    }

    let capacity = usize::try_from(opened.len())
        .unwrap_or(0)
        .min(usize::try_from(MAX_SETUP_BYTES).unwrap_or(0));
    let mut bytes = Vec::with_capacity(capacity);
    let mut limited = file.take(MAX_SETUP_BYTES.saturating_add(1));
    let read = limited
        .read_to_end(&mut bytes)
        .map_err(|error| io::Error::new(error.kind(), "cannot read setup file"))?;
    if read as u64 > MAX_SETUP_BYTES {
        return Err(too_large());
    }

    String::from_utf8(bytes)
        .map(Some)
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "setup file is not valid UTF-8"))
}

/// Reports the entry's own metadata, or `None` when nothing exists at `path`.
fn symlink_metadata_or_absent(
    path: &Path,
    failure: &'static str,
) -> io::Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) if error.kind() == io::ErrorKind::NotADirectory => {
            Err(invalid("a target path component is not a directory"))
        }
        Err(error) => Err(io::Error::new(error.kind(), failure)),
    }
}

#[cfg(unix)]
fn same_file(first: &fs::Metadata, second: &fs::Metadata) -> bool {
    use std::os::unix::fs::MetadataExt;
    first.dev() == second.dev() && first.ino() == second.ino()
}

#[cfg(not(unix))]
fn same_file(_first: &fs::Metadata, _second: &fs::Metadata) -> bool {
    true
}

fn invalid(message: &'static str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, message)
}

fn too_large() -> io::Error {
    io::Error::new(
        io::ErrorKind::InvalidData,
        "setup file is larger than the 1 MiB limit",
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};

    const SETUP_BODY: &str = "{\n  \"format_version\": 1\n}\n";

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    struct TempRepo {
        path: PathBuf,
    }

    impl TempRepo {
        fn new() -> Self {
            let nanos = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|elapsed| elapsed.as_nanos())
                .unwrap_or(0);
            let unique = COUNTER.fetch_add(1, Ordering::Relaxed);
            let path = env::temp_dir().join(format!(
                "capy-doctor-target-{}-{nanos}-{unique}",
                std::process::id()
            ));
            fs::create_dir_all(&path).expect("create temporary repository");
            Self { path }
        }

        fn root(&self) -> &Path {
            &self.path
        }

        fn dir(&self, relative: &str) -> PathBuf {
            let path = self.path.join(relative);
            fs::create_dir_all(&path).expect("create temporary directory");
            path
        }

        fn file(&self, relative: &str, contents: impl AsRef<[u8]>) -> PathBuf {
            let path = self.path.join(relative);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).expect("create temporary parent");
            }
            fs::write(&path, contents).expect("write temporary file");
            path
        }
    }

    impl Drop for TempRepo {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[cfg(unix)]
    impl TempRepo {
        fn symlink(&self, relative: &str, target: &Path) -> PathBuf {
            let path = self.path.join(relative);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).expect("create temporary parent");
            }
            std::os::unix::fs::symlink(target, &path).expect("create temporary symlink");
            path
        }
    }

    static CWD_LOCK: Mutex<()> = Mutex::new(());

    /// Takes exclusive ownership of the process current directory.
    ///
    /// Everything that reads or writes the process current directory holds this lock,
    /// so a caller that inspects the directory before and after another operation must
    /// keep the guard for the whole span.
    fn lock_current_dir() -> std::sync::MutexGuard<'static, ()> {
        CWD_LOCK.lock().unwrap_or_else(|error| error.into_inner())
    }

    /// Runs `body` with the process current directory set to `dir`.
    fn with_current_dir<R>(dir: &Path, body: impl FnOnce() -> R) -> R {
        let _guard = lock_current_dir();
        with_current_dir_locked(dir, body)
    }

    /// Sets the process current directory to `dir` and runs `body` under it.
    ///
    /// The caller must hold `CWD_LOCK`. The previous directory is restored by a drop
    /// guard, so a panic inside `body` cannot leave the rest of the test binary running
    /// in a removed directory.
    fn with_current_dir_locked<R>(dir: &Path, body: impl FnOnce() -> R) -> R {
        struct RestoreDir {
            previous: PathBuf,
        }

        impl Drop for RestoreDir {
            fn drop(&mut self) {
                let _ = env::set_current_dir(&self.previous);
            }
        }

        let previous = env::current_dir().expect("read current directory");
        env::set_current_dir(dir).expect("enter temporary directory");
        let _restore = RestoreDir { previous };
        body()
    }

    #[test]
    fn directory_root_without_capy_is_none() {
        let repo = TempRepo::new();
        assert_eq!(read_setup(repo.root()).expect("valid root"), None);
    }

    #[test]
    fn directory_root_without_setup_is_none() {
        let repo = TempRepo::new();
        repo.dir(".capy");
        assert_eq!(read_setup(repo.root()).expect("valid root"), None);
    }

    #[test]
    fn directory_root_reads_setup() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", SETUP_BODY);
        assert_eq!(
            read_setup(repo.root()).expect("valid root"),
            Some(SETUP_BODY.to_string())
        );
    }

    #[test]
    fn absolute_direct_path_reads_setup() {
        let repo = TempRepo::new();
        let target = repo.file(".capy/setup.json", SETUP_BODY);
        assert_eq!(
            read_setup(&target).expect("valid direct path"),
            Some(SETUP_BODY.to_string())
        );
    }

    #[test]
    fn relative_direct_path_uses_current_dir_as_root() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", SETUP_BODY);
        let result = with_current_dir(repo.root(), || read_setup(Path::new(".capy/setup.json")));
        assert_eq!(
            result.expect("valid relative direct path"),
            Some(SETUP_BODY.to_string())
        );
    }

    #[test]
    fn relative_directory_root_reads_setup() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", SETUP_BODY);
        let result = with_current_dir(repo.root(), || read_setup(Path::new(".")));
        assert_eq!(
            result.expect("valid '.' root"),
            Some(SETUP_BODY.to_string())
        );
    }

    #[test]
    fn with_current_dir_restores_after_panic() {
        let repo = TempRepo::new();
        let _guard = lock_current_dir();
        let before = env::current_dir().expect("read current directory");
        let outcome =
            std::panic::catch_unwind(|| with_current_dir_locked(repo.root(), || panic!("boom")));
        assert!(outcome.is_err());
        assert_eq!(
            env::current_dir().expect("read current directory"),
            before,
            "current directory left changed by a panicking body"
        );
    }

    #[test]
    fn direct_path_with_missing_root_is_error() {
        let repo = TempRepo::new();
        let target = repo.root().join("nested/.capy/setup.json");
        assert_eq!(
            read_setup(&target).expect_err("missing root").kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn missing_setup_at_direct_path_is_none() {
        let repo = TempRepo::new();
        repo.dir(".capy");
        let target = repo.root().join(".capy/setup.json");
        assert_eq!(read_setup(&target).expect("valid root"), None);
    }

    #[test]
    fn empty_target_is_error() {
        assert_eq!(
            read_setup(Path::new("")).expect_err("empty target").kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn plain_file_target_is_error() {
        let repo = TempRepo::new();
        let target = repo.file("notes.txt", "not a setup file");
        assert_eq!(
            read_setup(&target).expect_err("file target").kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn non_utf8_setup_is_error() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", [0xff, 0xfe, 0x00]);
        assert_eq!(
            read_setup(repo.root()).expect_err("invalid UTF-8").kind(),
            io::ErrorKind::InvalidData
        );
    }

    #[test]
    fn oversized_setup_is_error() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", vec![b'a'; MAX_SETUP_BYTES as usize + 1]);
        assert_eq!(
            read_setup(repo.root()).expect_err("oversized").kind(),
            io::ErrorKind::InvalidData
        );
    }

    #[test]
    fn setup_at_the_size_limit_is_read() {
        let repo = TempRepo::new();
        let body = vec![b'a'; MAX_SETUP_BYTES as usize];
        repo.file(".capy/setup.json", &body);
        let contents = read_setup(repo.root())
            .expect("size limit accepted")
            .expect("setup present");
        assert_eq!(
            contents.as_bytes(),
            body.as_slice(),
            "contents at the limit were truncated"
        );
    }

    #[test]
    fn capy_component_that_is_a_file_is_error() {
        let repo = TempRepo::new();
        repo.file(".capy", "not a directory");
        assert_eq!(
            read_setup(repo.root()).expect_err("wrong type").kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn setup_path_that_is_a_directory_is_error() {
        let repo = TempRepo::new();
        repo.dir(".capy/setup.json");
        assert_eq!(
            read_setup(repo.root())
                .expect_err("directory instead of file")
                .kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn errors_do_not_echo_the_target_path() {
        let repo = TempRepo::new();
        let target = repo.root().join("secret-marker-root/.capy/setup.json");
        let message = read_setup(&target).expect_err("missing root").to_string();
        assert!(!message.contains("secret-marker-root"), "{message}");
        assert!(
            !message.contains(&repo.path.display().to_string()),
            "{message}"
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlinked_setup_file_is_rejected() {
        let repo = TempRepo::new();
        let outside = TempRepo::new();
        let outside_setup = outside.file("elsewhere.json", SETUP_BODY);
        repo.symlink(".capy/setup.json", &outside_setup);

        assert_eq!(
            read_setup(repo.root())
                .expect_err("linked setup file")
                .kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlinked_capy_directory_is_rejected() {
        let repo = TempRepo::new();
        let outside = TempRepo::new();
        outside.file("setup.json", SETUP_BODY);
        repo.symlink(".capy", outside.root());

        assert_eq!(
            read_setup(repo.root())
                .expect_err("linked .capy directory")
                .kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlinked_root_is_accepted() {
        let repo = TempRepo::new();
        repo.file(".capy/setup.json", SETUP_BODY);
        let holder = TempRepo::new();
        let link = holder.symlink("root-link", repo.root());

        assert_eq!(
            read_setup(&link).expect("linked root accepted"),
            Some(SETUP_BODY.to_string())
        );
    }

    #[cfg(unix)]
    #[test]
    fn fifo_setup_path_is_rejected() {
        let repo = TempRepo::new();
        let setup_dir = repo.dir(".capy");
        let target = setup_dir.join("setup.json");
        let created = std::process::Command::new("mkfifo")
            .arg(&target)
            .status()
            .map(|status| status.success())
            .unwrap_or(false);
        if !created {
            return;
        }

        assert_eq!(
            read_setup(repo.root()).expect_err("fifo setup path").kind(),
            io::ErrorKind::InvalidInput
        );
    }
}
