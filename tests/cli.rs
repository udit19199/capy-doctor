//! Integration tests for the documented capy-doctor CLI contract.
//!
//! Fixtures are written to per-test temporary directories so the repository
//! itself never contains a `.capy/setup.json`.

use std::fs;
use std::path::PathBuf;
use std::process::{Command, Output};
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::Value;

const BIN: &str = env!("CARGO_BIN_EXE_capy-doctor");

const VALID_SETUP: &str = r#"{
  "format_version": 1,
  "scripts": {
    "initialize": "npm ci",
    "refresh": "git fetch --all"
  },
  "startup": [
    {
      "name": "web",
      "command": "npm run dev",
      "port": 3000
    }
  ],
  "timeouts": {
    "initialize": 600,
    "refresh": 120
  }
}"#;

static NEXT_DIR: AtomicUsize = AtomicUsize::new(0);

struct TempRepo {
    root: PathBuf,
}

impl TempRepo {
    fn new(label: &str) -> Self {
        let id = NEXT_DIR.fetch_add(1, Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!(
            "capy-doctor-test-{}-{id}-{label}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).expect("create temporary repository");
        Self { root }
    }

    fn write(&self, relative: &str, contents: &str) {
        self.write_bytes(relative, contents.as_bytes());
    }

    fn write_bytes(&self, relative: &str, contents: &[u8]) {
        let path = self.root.join(relative);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create fixture directory");
        }
        fs::write(path, contents).expect("write fixture");
    }

    fn setup(&self, contents: &str) {
        self.write(".capy/setup.json", contents);
    }

    fn run(&self, args: &[&str]) -> Output {
        Command::new(BIN)
            .current_dir(&self.root)
            .env_remove("GITHUB_ACTIONS")
            .args(args)
            .output()
            .expect("run capy-doctor")
    }
}

impl Drop for TempRepo {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

fn stderr(output: &Output) -> String {
    String::from_utf8_lossy(&output.stderr).into_owned()
}

fn combined(output: &Output) -> String {
    format!("{}\n{}", stdout(output), stderr(output))
}

fn exit_code(output: &Output) -> i32 {
    output.status.code().expect("process terminated by signal")
}

fn envelope(output: &Output) -> Value {
    let text = stdout(output);
    serde_json::from_str(text.trim()).unwrap_or_else(|error| {
        panic!(
            "expected a JSON envelope on stdout, got {error}\nstdout:\n{text}\nstderr:\n{}",
            stderr(output)
        )
    })
}

fn findings(output: &Output) -> Vec<Value> {
    envelope(output)
        .get("findings")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_else(|| panic!("envelope without findings array: {}", stdout(output)))
}

fn has_rule(findings: &[Value], rule_id: &str) -> bool {
    findings.iter().any(|finding| finding["ruleId"] == rule_id)
}

fn severity_of<'a>(findings: &'a [Value], rule_id: &str) -> Option<&'a str> {
    findings
        .iter()
        .find(|finding| finding["ruleId"] == rule_id)
        .and_then(|finding| finding["severity"].as_str())
}

fn mentions_line(text: &str, line: u32) -> bool {
    [
        format!("line {line}"),
        format!("line={line}"),
        format!("line:{line}"),
        format!("\"line\": {line}"),
        format!("\"line\":{line}"),
        format!(":{line}:"),
    ]
    .iter()
    .any(|pattern| text.contains(pattern))
}

#[test]
fn valid_setup_exits_zero() {
    let repo = TempRepo::new("valid");
    repo.setup(VALID_SETUP);

    let text = repo.run(&["."]);
    assert_eq!(
        exit_code(&text),
        0,
        "text output failed: {}",
        combined(&text)
    );

    let json = repo.run(&[".", "--format", "json"]);
    assert_eq!(exit_code(&json), 0, "{}", combined(&json));
    assert_eq!(envelope(&json)["setupFound"], Value::Bool(true));
    let list = findings(&json);
    assert!(list.is_empty(), "valid setup produced findings: {list:?}");
}

#[test]
fn direct_setup_path_is_accepted() {
    let repo = TempRepo::new("direct-path");
    repo.setup(VALID_SETUP);

    let out = repo.run(&[".capy/setup.json"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
}

#[test]
fn default_path_is_the_current_directory() {
    let repo = TempRepo::new("default-path");
    repo.setup(VALID_SETUP);

    let out = repo.run(&[]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    assert_eq!(stdout(&out), "capy-doctor: no findings\n");
    assert!(stderr(&out).is_empty(), "{}", stderr(&out));
}

#[test]
fn missing_setup_passes_by_default() {
    let repo = TempRepo::new("missing");
    let text = repo.run(&["."]);
    assert_eq!(exit_code(&text), 0, "{}", combined(&text));

    let json = repo.run(&[".", "--format", "json"]);
    assert_eq!(exit_code(&json), 0, "{}", combined(&json));
    assert!(stderr(&json).is_empty(), "{}", stderr(&json));
    assert_eq!(envelope(&json)["setupFound"], Value::Bool(false));
    assert!(findings(&json).is_empty(), "unexpected findings");
}

#[test]
fn missing_setup_passes_on_the_default_path() {
    let repo = TempRepo::new("missing-default");
    let out = repo.run(&[]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    assert!(stdout(&out).contains("not found"), "{}", stdout(&out));
}

#[test]
fn require_setup_passes_when_the_file_is_present() {
    let repo = TempRepo::new("require-present");
    repo.setup(VALID_SETUP);

    let out = repo.run(&[".", "--require-setup"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    assert!(stderr(&out).is_empty(), "{}", stderr(&out));
}

#[test]
fn require_setup_fails_when_missing() {
    let repo = TempRepo::new("require");
    let out = repo.run(&[".", "--require-setup", "--format", "json"]);
    assert_eq!(exit_code(&out), 1, "{}", combined(&out));
    assert_eq!(envelope(&out)["setupFound"], Value::Bool(false));

    let list = findings(&out);
    assert!(
        has_rule(&list, "CD-SETUP-001"),
        "missing CD-SETUP-001: {list:?}"
    );
    assert_eq!(severity_of(&list, "CD-SETUP-001"), Some("error"));
}

#[test]
fn malformed_json_fails_with_one_based_location() {
    let repo = TempRepo::new("malformed");
    repo.setup(
        "{\n  \"format_version\": 1,\n  \"scripts\": {\n    \"initialize\": not-json\n  }\n}\n",
    );

    let text = repo.run(&["."]);
    assert_eq!(exit_code(&text), 1, "{}", combined(&text));
    let rendered = combined(&text);
    assert!(rendered.contains("CD-JSON-001"), "{rendered}");
    assert!(
        mentions_line(&rendered, 4),
        "expected a one-based location on line 4 in: {rendered}"
    );

    let json = repo.run(&[".", "--format", "json"]);
    assert_eq!(exit_code(&json), 1, "{}", combined(&json));
    let list = findings(&json);
    assert!(
        has_rule(&list, "CD-JSON-001"),
        "missing CD-JSON-001: {list:?}"
    );
    assert_eq!(severity_of(&list, "CD-JSON-001"), Some("error"));
}

#[test]
fn missing_format_version_warns_by_default() {
    let repo = TempRepo::new("format-version");
    repo.setup("{\n  \"scripts\": {\n    \"initialize\": \"npm ci\"\n  }\n}\n");

    let out = repo.run(&[".", "--format", "json"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    let list = findings(&out);
    assert_eq!(
        severity_of(&list, "CD-SCHEMA-001"),
        Some("warning"),
        "{list:?}"
    );
}

#[test]
fn fail_on_warning_escalates_the_exit_code() {
    let repo = TempRepo::new("fail-on-warning");
    repo.setup("{\n  \"scripts\": {\n    \"initialize\": \"npm ci\"\n  }\n}\n");

    let out = repo.run(&[".", "--fail-on", "warning"]);
    assert_eq!(exit_code(&out), 1, "{}", combined(&out));
    assert!(
        combined(&out).contains("CD-SCHEMA-001"),
        "{}",
        combined(&out)
    );
}

#[test]
fn clean_setup_survives_fail_on_warning() {
    let repo = TempRepo::new("clean-fail-on-warning");
    repo.setup(VALID_SETUP);

    let out = repo.run(&[".", "--fail-on", "warning"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
}

#[test]
fn unknown_top_level_key_warns_and_strict_promotes_it() {
    let repo = TempRepo::new("unknown-key");
    repo.setup("{\n  \"format_version\": 1,\n  \"not_a_setup_key\": true\n}\n");

    let out = repo.run(&[".", "--format", "json"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    let list = findings(&out);
    assert_eq!(
        severity_of(&list, "CD-SCHEMA-004"),
        Some("warning"),
        "{list:?}"
    );

    let strict = repo.run(&[".", "--strict", "--format", "json"]);
    assert_eq!(exit_code(&strict), 1, "{}", combined(&strict));
    let list = findings(&strict);
    assert_eq!(
        severity_of(&list, "CD-SCHEMA-004"),
        Some("error"),
        "{list:?}"
    );
}

#[test]
fn bogus_target_path_exits_two_without_echoing_the_path() {
    let repo = TempRepo::new("bogus-path");
    repo.setup(VALID_SETUP);

    for target in ["does-not-exist", "marker-root/nested"] {
        let out = repo.run(&[target]);
        assert_eq!(exit_code(&out), 2, "target {target}: {}", combined(&out));
        assert!(stdout(&out).is_empty(), "target {target}: {}", stdout(&out));
        let rendered = stderr(&out);
        assert!(
            rendered.contains("repository root does not exist"),
            "target {target}: {rendered}"
        );
        assert!(!rendered.contains(target), "target {target}: {rendered}");
        assert!(
            !rendered.contains(&repo.root.display().to_string()),
            "target {target}: {rendered}"
        );
    }
}

#[test]
fn non_utf8_setup_is_an_operational_failure() {
    let repo = TempRepo::new("non-utf8");
    repo.write_bytes(".capy/setup.json", &[0xff, 0xfe, 0x00, b'{', b'}']);

    let out = repo.run(&["."]);
    assert_eq!(exit_code(&out), 2, "{}", combined(&out));
    assert!(stdout(&out).is_empty(), "{}", stdout(&out));
    let rendered = stderr(&out);
    assert!(rendered.contains("not valid UTF-8"), "{rendered}");
    assert!(
        !rendered.contains(&repo.root.display().to_string()),
        "{rendered}"
    );
}

#[test]
fn oversized_setup_is_an_operational_failure() {
    let repo = TempRepo::new("oversized");
    repo.write_bytes(".capy/setup.json", &vec![b'a'; 1024 * 1024 + 1]);

    let out = repo.run(&["."]);
    assert_eq!(exit_code(&out), 2, "{}", combined(&out));
    assert!(stdout(&out).is_empty(), "{}", stdout(&out));
    let rendered = stderr(&out);
    assert!(rendered.contains("1 MiB limit"), "{rendered}");
    assert!(
        !rendered.contains(&repo.root.display().to_string()),
        "{rendered}"
    );
}

#[test]
fn invalid_cli_usage_exits_two() {
    let repo = TempRepo::new("usage");
    repo.setup(VALID_SETUP);

    for args in [
        vec![".", "--format", "yaml"],
        vec![".", "--no-such-flag"],
        vec![".", "--fail-on", "fatal"],
    ] {
        let out = repo.run(&args);
        assert_eq!(exit_code(&out), 2, "args {args:?}: {}", combined(&out));
    }
}

#[test]
fn github_format_emits_a_file_annotation() {
    let repo = TempRepo::new("github-warning");
    repo.setup("{\n  \"scripts\": {\n    \"initialize\": \"npm ci\"\n  }\n}\n");

    let out = repo.run(&[".", "--format", "github"]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    assert!(stderr(&out).is_empty(), "{}", stderr(&out));
    let rendered = stdout(&out);
    assert!(
        rendered.lines().any(|line| line.starts_with("::warning ")
            && line.contains("file=")
            && line.contains(".capy/setup.json")),
        "no ::warning annotation for .capy/setup.json in: {rendered}"
    );
}

#[test]
fn github_format_emits_error_for_malformed_json() {
    let repo = TempRepo::new("github-error");
    repo.setup(
        "{\n  \"format_version\": 1,\n  \"scripts\": {\n    \"initialize\": not-json\n  }\n}\n",
    );

    let out = repo.run(&[".", "--format", "github"]);
    assert_eq!(exit_code(&out), 1, "{}", combined(&out));
    assert!(stderr(&out).is_empty(), "{}", stderr(&out));
    let rendered = stdout(&out);
    assert!(
        rendered.lines().any(|line| line.starts_with("::error ")
            && line.contains("file=")
            && line.contains(".capy/setup.json")),
        "no ::error annotation for .capy/setup.json in: {rendered}"
    );
}

#[test]
fn validation_does_not_execute_setup_commands() {
    let repo = TempRepo::new("no-execution");
    repo.setup(
        r#"{
  "format_version": 1,
  "scripts": {
    "initialize": "touch sentinel-executed"
  },
  "not_a_setup_key": "touch sentinel-unknown"
}"#,
    );

    let out = repo.run(&["."]);
    assert_eq!(exit_code(&out), 0, "{}", combined(&out));
    assert!(
        !repo.root.join("sentinel-executed").exists(),
        "validator executed an initialize command"
    );
    assert!(
        !repo.root.join("sentinel-unknown").exists(),
        "validator executed an unknown key value"
    );
}
