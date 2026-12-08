use std::io::{self, Write};
use std::path::PathBuf;
use std::process::ExitCode;

use capy_doctor::{Finding, SETUP_PATH, Severity, validate};
use clap::{Parser, ValueEnum};
use serde::Serialize;

mod target;

const MISSING_SETUP_MESSAGE: &str = "no setup file was found; add .capy/setup.json";

#[derive(Debug, Parser)]
#[command(
    name = "capy-doctor",
    version,
    about = "Validate .capy/setup.json before a bad Capy environment setup reaches a branch"
)]
struct Cli {
    /// Repository root, or a direct path to .capy/setup.json
    #[arg(default_value = ".")]
    path: PathBuf,

    /// Output format
    #[arg(long, value_enum, default_value = "text")]
    format: Format,

    /// Lowest severity that makes the command fail
    #[arg(long = "fail-on", value_enum, default_value = "error")]
    fail_on: FailOn,

    /// Fail when .capy/setup.json is missing
    #[arg(long = "require-setup")]
    require_setup: bool,

    /// Treat unknown setup fields as errors
    #[arg(long)]
    strict: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, ValueEnum)]
enum Format {
    Text,
    Json,
    Github,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, ValueEnum)]
enum FailOn {
    Error,
    Warning,
    Info,
}

impl From<FailOn> for Severity {
    fn from(value: FailOn) -> Self {
        match value {
            FailOn::Error => Severity::Error,
            FailOn::Warning => Severity::Warning,
            FailOn::Info => Severity::Info,
        }
    }
}

#[derive(Serialize)]
struct JsonReport<'a> {
    #[serde(rename = "setupFound")]
    setup_found: bool,
    findings: &'a [Finding],
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    run(&cli)
}

fn run(cli: &Cli) -> ExitCode {
    let content = match target::read_setup(&cli.path) {
        Ok(content) => content,
        Err(err) => {
            eprintln!("capy-doctor: could not read setup: {err}");
            return ExitCode::from(2);
        }
    };

    let setup_found = content.is_some();
    let mut findings = match &content {
        Some(source) => validate(source, cli.strict),
        None => Vec::new(),
    };

    if !setup_found && cli.require_setup {
        findings.push(Finding {
            rule_id: "CD-SETUP-001",
            severity: Severity::Error,
            message: MISSING_SETUP_MESSAGE.to_string(),
            file: SETUP_PATH,
            line: None,
            column: None,
        });
    }

    let stdout = io::stdout();
    let mut out = stdout.lock();
    let rendered = match cli.format {
        Format::Json => write_json(&mut out, setup_found, &findings),
        Format::Github => write_github(&mut out, &findings),
        Format::Text => write_text(&mut out, setup_found, &findings),
    };

    if rendered.and_then(|()| out.flush()).is_err() {
        eprintln!("capy-doctor: failed to write output");
        return ExitCode::from(2);
    }

    let threshold: Severity = cli.fail_on.into();
    if findings.iter().any(|finding| finding.severity >= threshold) {
        ExitCode::from(1)
    } else {
        ExitCode::SUCCESS
    }
}

fn write_text(out: &mut impl Write, setup_found: bool, findings: &[Finding]) -> io::Result<()> {
    if !setup_found && findings.is_empty() {
        return writeln!(
            out,
            "capy-doctor: {SETUP_PATH} not found; nothing to validate (pass --require-setup to fail on a missing setup file)"
        );
    }

    if findings.is_empty() {
        return writeln!(out, "capy-doctor: no findings");
    }

    for finding in findings {
        write!(out, "{}", finding.file)?;
        if let Some(line) = finding.line {
            write!(out, ":{line}")?;
            if let Some(column) = finding.column {
                write!(out, ":{column}")?;
            }
        }
        writeln!(
            out,
            ": {} {}: {}",
            severity_label(finding.severity),
            finding.rule_id,
            finding.message
        )?;
    }
    Ok(())
}

fn write_json(out: &mut impl Write, setup_found: bool, findings: &[Finding]) -> io::Result<()> {
    let report = JsonReport {
        setup_found,
        findings,
    };
    serde_json::to_writer_pretty(&mut *out, &report).map_err(io::Error::other)?;
    writeln!(out)
}

fn write_github(out: &mut impl Write, findings: &[Finding]) -> io::Result<()> {
    for finding in findings {
        write!(
            out,
            "::{} file={},title={}",
            annotation_label(finding.severity),
            escape_property(SETUP_PATH),
            escape_property(finding.rule_id)
        )?;
        if let Some(line) = finding.line {
            write!(out, ",line={line}")?;
            if let Some(column) = finding.column {
                write!(out, ",col={column}")?;
            }
        }
        writeln!(out, "::{}", escape_data(&finding.message))?;
    }
    Ok(())
}

fn severity_label(severity: Severity) -> &'static str {
    match severity {
        Severity::Error => "error",
        Severity::Warning => "warning",
        Severity::Info => "info",
    }
}

fn annotation_label(severity: Severity) -> &'static str {
    match severity {
        Severity::Error => "error",
        Severity::Warning => "warning",
        Severity::Info => "notice",
    }
}

fn escape(value: &str, property_chars: &[char]) -> String {
    let mut escaped = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '%' => escaped.push_str("%25"),
            '\r' => escaped.push_str("%0D"),
            '\n' => escaped.push_str("%0A"),
            ':' if property_chars.contains(&ch) => escaped.push_str("%3A"),
            ',' if property_chars.contains(&ch) => escaped.push_str("%2C"),
            _ => escaped.push(ch),
        }
    }
    escaped
}

fn escape_data(value: &str) -> String {
    escape(value, &[])
}

fn escape_property(value: &str) -> String {
    escape(value, &[':', ','])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn finding(severity: Severity, line: Option<usize>, column: Option<usize>) -> Finding {
        Finding {
            rule_id: "CD-TEST-001",
            severity,
            message: "100% wrong\nnext".to_string(),
            file: SETUP_PATH,
            line,
            column,
        }
    }

    fn missing_finding() -> Finding {
        Finding {
            rule_id: "CD-SETUP-001",
            severity: Severity::Error,
            message: MISSING_SETUP_MESSAGE.to_string(),
            file: SETUP_PATH,
            line: None,
            column: None,
        }
    }

    fn render(format: Format, setup_found: bool, findings: &[Finding]) -> String {
        let mut out = Vec::new();
        match format {
            Format::Text => write_text(&mut out, setup_found, findings),
            Format::Json => write_json(&mut out, setup_found, findings),
            Format::Github => write_github(&mut out, findings),
        }
        .expect("render to memory");
        String::from_utf8(out).expect("utf-8 output")
    }

    #[test]
    fn text_points_at_location() {
        let report = render(
            Format::Text,
            true,
            &[finding(Severity::Warning, Some(4), Some(9))],
        );
        assert_eq!(
            report,
            ".capy/setup.json:4:9: warning CD-TEST-001: 100% wrong\nnext\n"
        );
    }

    #[test]
    fn text_renders_required_missing_setup_as_finding() {
        let report = render(Format::Text, false, &[missing_finding()]);
        assert_eq!(
            report,
            ".capy/setup.json: error CD-SETUP-001: no setup file was found; add .capy/setup.json\n"
        );
    }

    #[test]
    fn text_notes_missing_optional_setup() {
        let report = render(Format::Text, false, &[]);
        assert!(report.contains("not found"));
        assert!(report.contains("--require-setup"));
    }

    #[test]
    fn text_clean_run_has_no_findings() {
        assert_eq!(
            render(Format::Text, true, &[]),
            "capy-doctor: no findings\n"
        );
    }

    #[test]
    fn json_envelope_uses_contract_names() {
        let report = render(
            Format::Json,
            true,
            &[finding(Severity::Error, Some(2), None)],
        );
        let parsed: serde_json::Value = serde_json::from_str(&report).expect("parseable json");
        assert_eq!(parsed["setupFound"], serde_json::Value::Bool(true));
        assert_eq!(parsed["findings"][0]["ruleId"], "CD-TEST-001");
        assert_eq!(parsed["findings"][0]["severity"], "error");
        assert_eq!(parsed["findings"][0]["line"], 2);
        assert!(parsed["findings"][0]["column"].is_null());
    }

    #[test]
    fn json_missing_setup_is_clean_and_parseable() {
        let report = render(Format::Json, false, &[]);
        let parsed: serde_json::Value = serde_json::from_str(&report).expect("parseable json");
        assert_eq!(parsed["setupFound"], serde_json::Value::Bool(false));
        assert_eq!(parsed["findings"], serde_json::json!([]));
    }

    #[test]
    fn github_annotations_escape_data_and_properties() {
        let report = render(
            Format::Github,
            true,
            &[finding(Severity::Info, Some(3), Some(7))],
        );
        assert_eq!(
            report,
            "::notice file=.capy/setup.json,title=CD-TEST-001,line=3,col=7::100%25 wrong%0Anext\n"
        );
        assert_eq!(escape_property("a:b,c%"), "a%3Ab%2Cc%25");
        assert_eq!(escape_data("a:b,c\r\n%"), "a:b,c%0D%0A%25");
    }

    #[test]
    fn info_keeps_its_name_outside_annotations() {
        let findings = [finding(Severity::Info, Some(1), Some(1))];
        assert!(
            render(Format::Text, true, &findings).contains(" info CD-TEST-001: "),
            "text output renamed info"
        );
        let parsed: serde_json::Value =
            serde_json::from_str(&render(Format::Json, true, &findings)).expect("parseable json");
        assert_eq!(parsed["findings"][0]["severity"], "info");
        assert!(render(Format::Github, true, &findings).starts_with("::notice "));
    }

    #[test]
    fn github_clean_run_is_empty() {
        assert_eq!(render(Format::Github, true, &[]), "");
    }

    #[test]
    fn severity_threshold_order_is_info_warning_error() {
        assert!(Severity::Info < Severity::Warning);
        assert!(Severity::Warning < Severity::Error);
    }
}
