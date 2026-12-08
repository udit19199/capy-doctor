//! Static validation core for Capy `.capy/setup.json` files.
//!
//! The core is deliberately free of I/O and presentation concerns: callers hand
//! in the file contents, receive [`Finding`] values, and decide how to render
//! them and which exit code to use.

use std::collections::HashSet;

use serde::Serialize;

/// Repository-relative path of the Capy setup file.
pub const SETUP_PATH: &str = ".capy/setup.json";

const RULE_JSON_001: &str = "CD-JSON-001";
const RULE_SCHEMA_001: &str = "CD-SCHEMA-001";
const RULE_SCHEMA_002: &str = "CD-SCHEMA-002";
const RULE_SCHEMA_003: &str = "CD-SCHEMA-003";
const RULE_SCHEMA_004: &str = "CD-SCHEMA-004";

const RECOGNIZED_TOP_LEVEL_KEYS: [&str; 6] = [
    "$schema",
    "format_version",
    "scripts",
    "timeouts",
    "startup",
    "commands",
];

/// Confidence and failure weight of a finding.
#[derive(Copy, Clone, Debug, Eq, PartialEq, Ord, PartialOrd, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Info,
    Warning,
    Error,
}

/// One validation result.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Finding {
    pub rule_id: &'static str,
    pub severity: Severity,
    pub message: String,
    pub file: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<usize>,
}

impl Finding {
    fn new(
        rule_id: &'static str,
        severity: Severity,
        message: &str,
        position: Option<(usize, usize)>,
    ) -> Self {
        Self {
            rule_id,
            severity,
            message: message.to_string(),
            file: SETUP_PATH,
            line: position.map(|(line, _)| line),
            column: position.map(|(_, column)| column),
        }
    }
}

/// Validate the contents of a setup file.
///
/// `strict` escalates unknown top-level keys from warnings to errors.
pub fn validate(source: &str, strict: bool) -> Vec<Finding> {
    let value: serde_json::Value = match serde_json::from_str(source) {
        Ok(value) => value,
        Err(error) => return vec![syntax_finding(&error)],
    };

    let lines = LineIndex::new(source);
    let root = lines.position(skip_whitespace(source.as_bytes(), 0));

    let Some(object) = value.as_object() else {
        return vec![Finding::new(
            RULE_SCHEMA_003,
            Severity::Error,
            "root value must be a JSON object",
            Some(root),
        )];
    };

    let keys = top_level_keys(source);
    let mut findings = Vec::new();

    match object.get("format_version") {
        None => findings.push(Finding::new(
            RULE_SCHEMA_001,
            Severity::Warning,
            "missing format_version; Capy expects format_version 1",
            Some(root),
        )),
        Some(serde_json::Value::Number(number)) if number.as_u64() == Some(1) => {}
        Some(_) => {
            let position = keys
                .iter()
                .rev()
                .find(|key| key.name == "format_version")
                .map(|key| lines.position(key.offset))
                .unwrap_or(root);
            findings.push(Finding::new(
                RULE_SCHEMA_002,
                Severity::Error,
                "unsupported format_version; only format_version 1 is supported",
                Some(position),
            ));
        }
    }

    let mut seen = HashSet::new();
    for key in &keys {
        if RECOGNIZED_TOP_LEVEL_KEYS.contains(&key.name.as_str()) || !seen.insert(key.name.as_str())
        {
            continue;
        }
        let (severity, message) = if strict {
            (
                Severity::Error,
                "unknown top-level key; strict mode rejects keys outside the documented setup shape",
            )
        } else {
            (
                Severity::Warning,
                "unknown top-level key; remove it or confirm Capy supports it",
            )
        };
        findings.push(Finding::new(
            RULE_SCHEMA_004,
            severity,
            message,
            Some(lines.position(key.offset)),
        ));
    }

    findings
}

fn syntax_finding(error: &serde_json::Error) -> Finding {
    Finding::new(
        RULE_JSON_001,
        Severity::Error,
        "could not parse JSON; check the input at the reported position",
        Some((error.line().max(1), error.column().max(1))),
    )
}

struct TopLevelKey {
    name: String,
    offset: usize,
}

/// Byte offsets of the keys directly inside the root object, in source order.
///
/// Callers pass source text that `serde_json` has already accepted, so the
/// scanner may assume well-formed input: strings are terminated, containers are
/// balanced, and `skip_value` never steps past the end of a value it starts.
fn top_level_keys(source: &str) -> Vec<TopLevelKey> {
    let bytes = source.as_bytes();
    let mut keys = Vec::new();
    let mut index = skip_whitespace(bytes, 0);
    if bytes.get(index) != Some(&b'{') {
        return keys;
    }
    index += 1;
    loop {
        index = skip_whitespace(bytes, index);
        if bytes.get(index) != Some(&b'"') {
            return keys;
        }
        let start = index;
        index = skip_string(bytes, index);
        let name = serde_json::from_str::<String>(&source[start..index]).unwrap_or_default();
        keys.push(TopLevelKey {
            name,
            offset: start,
        });
        index = skip_whitespace(bytes, index);
        if bytes.get(index) != Some(&b':') {
            return keys;
        }
        index = skip_value(bytes, index + 1);
        index = skip_whitespace(bytes, index);
        if bytes.get(index) != Some(&b',') {
            return keys;
        }
        index += 1;
    }
}

fn skip_whitespace(bytes: &[u8], mut index: usize) -> usize {
    while index < bytes.len() && bytes[index].is_ascii_whitespace() {
        index += 1;
    }
    index
}

fn skip_string(bytes: &[u8], mut index: usize) -> usize {
    index += 1;
    while index < bytes.len() {
        match bytes[index] {
            b'\\' => index += 2,
            b'"' => return index + 1,
            _ => index += 1,
        }
    }
    index
}

fn skip_value(bytes: &[u8], mut index: usize) -> usize {
    index = skip_whitespace(bytes, index);
    match bytes.get(index) {
        Some(b'"') => skip_string(bytes, index),
        Some(b'{') | Some(b'[') => {
            let mut depth = 0usize;
            while index < bytes.len() {
                match bytes[index] {
                    b'"' => {
                        index = skip_string(bytes, index);
                        continue;
                    }
                    b'{' | b'[' => depth += 1,
                    b'}' | b']' => {
                        depth -= 1;
                        if depth == 0 {
                            return index + 1;
                        }
                    }
                    _ => {}
                }
                index += 1;
            }
            index
        }
        _ => {
            while index < bytes.len()
                && bytes[index] != b','
                && bytes[index] != b'}'
                && bytes[index] != b']'
                && !bytes[index].is_ascii_whitespace()
            {
                index += 1;
            }
            index
        }
    }
}

/// Byte offsets of line starts, so each finding costs one binary search for its
/// line rather than a rescan of the source.
struct LineIndex {
    starts: Vec<usize>,
    len: usize,
}

impl LineIndex {
    fn new(source: &str) -> Self {
        let mut starts = vec![0];
        starts.extend(
            source
                .bytes()
                .enumerate()
                .filter(|(_, byte)| *byte == b'\n')
                .map(|(index, _)| index + 1),
        );
        Self {
            starts,
            len: source.len(),
        }
    }

    /// One-based line and byte column of a byte offset.
    fn position(&self, offset: usize) -> (usize, usize) {
        let offset = offset.min(self.len);
        let line = self.starts.partition_point(|start| *start <= offset);
        (line, offset - self.starts[line - 1] + 1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID_SETUP: &str = r#"{
  "$schema": "https://example.com/setup.v1.json",
  "format_version": 1,
  "scripts": {
    "initialize": "pnpm install",
    "refresh": "pnpm install"
  },
  "timeouts": {
    "initialize": 600,
    "refresh": 120
  },
  "startup": [
    { "name": "web", "command": "pnpm dev", "port": 3000, "timeout": 120 }
  ],
  "commands": [
    { "name": "test", "command": "pnpm test" }
  ]
}
"#;

    fn rule_ids(findings: &[Finding]) -> Vec<&'static str> {
        findings.iter().map(|finding| finding.rule_id).collect()
    }

    #[test]
    fn valid_setup_has_no_findings() {
        assert!(validate(VALID_SETUP, false).is_empty());
        assert!(validate(VALID_SETUP, true).is_empty());
    }

    #[test]
    fn malformed_json_reports_rule_and_position() {
        let source = "{\n  \"format_version\": 1,\n  \"scripts\": {,}\n}\n";
        let findings = validate(source, false);

        assert_eq!(findings.len(), 1);
        let finding = &findings[0];
        assert_eq!(finding.rule_id, "CD-JSON-001");
        assert_eq!(finding.severity, Severity::Error);
        assert_eq!(finding.file, SETUP_PATH);
        assert_eq!((finding.line, finding.column), (Some(3), Some(15)));
        assert!(!finding.message.contains("scripts"));
        assert!(!finding.message.contains(','));
    }

    #[test]
    fn truncated_input_points_at_the_source_position() {
        for (source, line, column) in [
            ("{\"format_version\": 1", 1, 20),
            (
                "{\n  \"format_version\": 1,\n  \"scripts\": {\n    \"initialize\": \"pnpm install\"\n  }",
                5,
                3,
            ),
            ("{\n  \"format_version\": 1,", 2, 22),
            ("{\n  \"format_version\": 1,\n", 3, 1),
            ("   ", 1, 3),
        ] {
            let findings = validate(source, false);
            assert_eq!(findings.len(), 1, "source: {source:?}");
            assert_eq!(findings[0].rule_id, "CD-JSON-001");
            assert_eq!(
                (findings[0].line, findings[0].column),
                (Some(line), Some(column)),
                "source: {source:?}"
            );
            assert!(findings[0].column.unwrap() >= 1);
        }
    }

    #[test]
    fn empty_input_is_a_syntax_error_at_line_one_column_one() {
        let findings = validate("", false);
        assert_eq!(rule_ids(&findings), vec!["CD-JSON-001"]);
        assert_eq!((findings[0].line, findings[0].column), (Some(1), Some(1)));
    }

    #[test]
    fn columns_are_one_based_bytes_after_unicode() {
        let source = "{\"format_version\": 1, \"note\": \"caf\u{e9} \u{65e5}\u{672c}\u{8a9e} \u{1f600}\", x}";
        let findings = validate(source, false);

        assert_eq!(rule_ids(&findings), vec!["CD-JSON-001"]);
        let marker = source.find(", x").expect("marker") + 2;
        let expected_column = marker + 1;
        let char_column = source[..marker].chars().count() + 1;

        assert_eq!(findings[0].line, Some(1));
        assert_eq!(findings[0].column, Some(expected_column));
        assert!(findings[0].column.unwrap() > char_column);
    }

    #[test]
    fn non_object_root_is_a_schema_error() {
        for source in ["[]", "\"text\"", "42", "null", "true"] {
            let findings = validate(source, false);
            assert_eq!(
                rule_ids(&findings),
                vec!["CD-SCHEMA-003"],
                "source: {source}"
            );
            assert_eq!(findings[0].severity, Severity::Error);
            assert_eq!((findings[0].line, findings[0].column), (Some(1), Some(1)));
            assert!(!findings[0].message.contains("text"));
        }
    }

    #[test]
    fn missing_format_version_warns() {
        let findings = validate("{\n  \"scripts\": {}\n}\n", false);
        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-001"]);
        assert_eq!(findings[0].severity, Severity::Warning);
    }

    #[test]
    fn missing_format_version_points_at_the_root_after_leading_whitespace() {
        let source = "\n  {\n  \"scripts\": {}\n}\n";
        let findings = validate(source, false);

        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-001"]);
        assert_eq!((findings[0].line, findings[0].column), (Some(2), Some(3)));
    }

    #[test]
    fn non_object_root_points_at_the_value_after_leading_whitespace() {
        for source in ["\n\n   [1, 2]\n", "\t\"text\""] {
            let findings = validate(source, false);
            assert_eq!(
                rule_ids(&findings),
                vec!["CD-SCHEMA-003"],
                "source: {source:?}"
            );
        }

        let findings = validate("\n\n   [1, 2]\n", false);
        assert_eq!((findings[0].line, findings[0].column), (Some(3), Some(4)));

        let findings = validate("\t\"text\"", false);
        assert_eq!((findings[0].line, findings[0].column), (Some(1), Some(2)));
    }

    #[test]
    fn unsupported_format_version_errors_at_the_key() {
        for (source, line) in [
            ("{\n  \"format_version\": 2\n}\n", 2),
            ("{\n  \"format_version\": \"1\"\n}\n", 2),
            ("{\n  \"format_version\": 1.5\n}\n", 2),
        ] {
            let findings = validate(source, false);
            assert_eq!(
                rule_ids(&findings),
                vec!["CD-SCHEMA-002"],
                "source: {source}"
            );
            assert_eq!(findings[0].severity, Severity::Error);
            assert_eq!(findings[0].line, Some(line));
            assert_eq!(findings[0].column, Some(3));
            assert!(!findings[0].message.contains("1.5"));
            assert!(!findings[0].message.contains("\"1\""));
            assert!(!findings[0].message.contains("format_version\":"));
        }
    }

    #[test]
    fn duplicate_format_version_reports_the_effective_occurrence() {
        let source = "{\"format_version\": 1, \"format_version\": 2}";
        let findings = validate(source, false);

        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-002"]);
        let expected_column = source.rfind("\"format_version\"").unwrap() + 1;
        assert_eq!(findings[0].line, Some(1));
        assert_eq!(findings[0].column, Some(expected_column));

        let still_supported = "{\"format_version\": 2, \"format_version\": 1}";
        assert!(validate(still_supported, false).is_empty());
    }

    #[test]
    fn positions_stay_accurate_late_in_a_large_file() {
        let entries = 2_000;
        let mut source = String::from("{\n  \"format_version\": 1,\n  \"startup\": [\n");
        for index in 0..entries {
            source.push_str(&format!(
                "    {{ \"name\": \"s{index}\", \"command\": \"serve {index}\", \"port\": {} }}{}\n",
                3000 + index,
                if index + 1 == entries { "" } else { "," }
            ));
        }
        source.push_str("  ],\n  \"vm_size\": \"hyper\"\n}\n");

        let findings = validate(&source, false);
        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-004"]);
        let expected_line = entries + 5;
        assert_eq!(findings[0].line, Some(expected_line));
        assert_eq!(findings[0].column, Some(3));
    }

    #[test]
    fn unknown_top_level_key_warns_without_echoing_names_or_values() {
        let source =
            "{\n  \"format_version\": 1,\n  \"vm_size\": \"hyper\",\n  \"branch\": \"main\"\n}\n";
        let findings = validate(source, false);

        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-004", "CD-SCHEMA-004"]);
        assert_eq!(findings[0].severity, Severity::Warning);
        assert_eq!((findings[0].line, findings[0].column), (Some(3), Some(3)));
        assert_eq!((findings[1].line, findings[1].column), (Some(4), Some(3)));
        for finding in &findings {
            for leaked in ["vm_size", "branch", "hyper", "main"] {
                assert!(!finding.message.contains(leaked), "leaked {leaked}");
            }
        }
    }

    #[test]
    fn strict_mode_escalates_unknown_keys() {
        let source = "{\"format_version\": 1, \"vm_size\": \"hyper\"}";
        let findings = validate(source, true);

        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-004"]);
        assert_eq!(findings[0].severity, Severity::Error);
    }

    #[test]
    fn nested_unknown_keys_are_ignored() {
        let source = r#"{
  "format_version": 1,
  "scripts": { "initialize": "pnpm install", "unexpected": "x" },
  "timeouts": { "initialize": 600 },
  "startup": [ { "name": "web", "command": "pnpm dev", "port": 3000, "extra": true } ],
  "commands": [ { "name": "test", "command": "pnpm test", "vm_size": "large" } ]
}"#;
        assert!(validate(source, false).is_empty());
        assert!(validate(source, true).is_empty());
    }

    #[test]
    fn repeated_unknown_keys_produce_deterministic_generic_findings() {
        let source = "{\n  \"format_version\": 1,\n  \"a\": 1,\n  \"b\": 2\n}";
        let first = validate(source, false);
        let second = validate(source, false);

        assert_eq!(first, second);
        assert_eq!(first[0].message, first[1].message);
    }

    #[test]
    fn secret_looking_values_are_never_echoed() {
        let secret = "ghp_0123456789abcdefghijklmnopqrstuvwxyz";
        let source = format!(
            "{{\n  \"format_version\": 1,\n  \"scripts\": {{ \"initialize\": \"curl -H 'token: {secret}'\" }},\n  \"api_token\": \"{secret}\"\n}}\n"
        );
        let findings = validate(&source, true);

        assert_eq!(rule_ids(&findings), vec!["CD-SCHEMA-004"]);
        assert!(!findings[0].message.contains(secret));
        assert!(!findings[0].message.contains("api_token"));
    }

    #[test]
    fn findings_serialize_with_camel_case_rule_id_and_omitted_coordinates() {
        let located = Finding::new(RULE_SCHEMA_001, Severity::Warning, "example", Some((3, 5)));
        let unlocated = Finding {
            line: None,
            column: None,
            ..located.clone()
        };

        assert_eq!(
            serde_json::to_value(&located).unwrap(),
            serde_json::json!({
                "ruleId": "CD-SCHEMA-001",
                "severity": "warning",
                "message": "example",
                "file": SETUP_PATH,
                "line": 3,
                "column": 5,
            })
        );
        assert_eq!(
            serde_json::to_value(&unlocated).unwrap(),
            serde_json::json!({
                "ruleId": "CD-SCHEMA-001",
                "severity": "warning",
                "message": "example",
                "file": SETUP_PATH,
            })
        );
    }

    #[test]
    fn severities_serialize_lowercase_and_compare_by_weight() {
        assert_eq!(serde_json::to_value(Severity::Info).unwrap(), "info");
        assert_eq!(serde_json::to_value(Severity::Warning).unwrap(), "warning");
        assert_eq!(serde_json::to_value(Severity::Error).unwrap(), "error");
        assert!(Severity::Info < Severity::Warning);
        assert!(Severity::Warning < Severity::Error);
    }
}
