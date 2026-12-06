use std::{collections::BTreeMap, sync::LazyLock};

use serde::{Deserialize, Serialize};

static FIXTURE: LazyLock<Fixture> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../catalog/identity-graph-demo.json"))
        .expect("grafo sintético inválido")
});

#[derive(Deserialize)]
struct Fixture {
    schema_version: String,
    release: String,
    max_tick: u32,
    source: String,
    edges: Vec<Edge>,
}

#[derive(Serialize, Deserialize)]
struct Edge {
    id: String,
    revision: u32,
    from: NodeRef,
    to: NodeRef,
    predicate: Predicate,
    valid_from: u32,
    valid_until: Option<u32>,
    recorded_at: u32,
}

#[derive(Serialize, Deserialize)]
struct NodeRef {
    id: String,
    version: u32,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Predicate {
    Coanotado,
}

#[derive(Serialize)]
pub struct Snapshot {
    schema_version: &'static str,
    release: &'static str,
    source: &'static str,
    evidence_type: &'static str,
    at: u32,
    known_at: u32,
    edges: Vec<&'static Edge>,
}

pub fn snapshot(at: u32, known_at: u32) -> Option<Snapshot> {
    if at > known_at || known_at > FIXTURE.max_tick {
        return None;
    }
    let mut latest = BTreeMap::<&str, &Edge>::new();
    for edge in FIXTURE
        .edges
        .iter()
        .filter(|edge| edge.recorded_at <= known_at)
    {
        let candidate = latest.entry(&edge.id).or_insert(edge);
        if candidate.revision < edge.revision {
            *candidate = edge;
        }
    }
    let edges = latest
        .into_values()
        .filter(|edge| edge.valid_from <= at && edge.valid_until.is_none_or(|end| at < end))
        .collect();
    Some(Snapshot {
        schema_version: &FIXTURE.schema_version,
        release: &FIXTURE.release,
        source: &FIXTURE.source,
        evidence_type: "simulacao",
        at,
        known_at,
        edges,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_uses_revisions_visible_at_cutoff_then_applies_validity() {
        assert!(snapshot(140, 139).is_none());
        assert!(snapshot(0, 360).is_none());
        assert!(snapshot(39, 39).unwrap().edges.is_empty());
        let previous_view = snapshot(140, 159).unwrap();
        assert_eq!(previous_view.edges[0].id, "rotina-e-bem-estar");
        assert_eq!(previous_view.edges[0].revision, 1);
        assert!(snapshot(140, 160).unwrap().edges.is_empty());
        let updated_view = snapshot(140, 170).unwrap();
        assert_eq!(updated_view.edges[0].id, "sono-e-bem-estar");
        assert_eq!(snapshot(119, 170).unwrap().edges[0].revision, 2);
        assert!(snapshot(120, 170).unwrap().edges.is_empty());
        assert!(snapshot(260, 260).unwrap().edges.is_empty());
    }
}
