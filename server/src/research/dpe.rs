use serde::Serialize;

pub const FIXTURE_ID: &str = "serie-contextual-sintetica";
pub const FIXTURE_VERSION: &str = "1.0.0";
pub const NOISE_SD: f64 = 0.6;
pub const CONTEXT_EFFECT: f64 = 1.1;
pub const LAG_EFFECT: f64 = 0.55;
const INTERCEPT: f64 = 0.4;

#[derive(Clone, Copy)]
pub enum Signal {
    Observed(f64),
    SimulatedMissing,
}

#[derive(Clone, Copy)]
pub struct Observation {
    pub tick: usize,
    pub context: u8,
    pub signal: Signal,
}

#[derive(Clone, Copy)]
pub struct Row {
    pub tick: usize,
    pub context: f64,
    pub previous: f64,
    pub target: f64,
}

#[derive(Serialize)]
pub struct Window {
    pub start: usize,
    pub end_exclusive: usize,
    pub eligible_pairs: usize,
}

pub struct Split {
    pub training: Vec<Row>,
    pub holdout: Vec<Row>,
    pub training_window: Window,
    pub holdout_window: Window,
    pub explicitly_missing: usize,
}

#[derive(Debug, PartialEq)]
pub enum InvalidSeries {
    Cut,
    Tick,
    Context,
    Signal,
}

pub fn split(series: &[Observation], cutoff: usize) -> Result<Split, InvalidSeries> {
    if cutoff == 0 || cutoff >= series.len() {
        return Err(InvalidSeries::Cut);
    }
    let mut explicitly_missing = 0;
    for (index, observation) in series.iter().enumerate() {
        if observation.tick != index {
            return Err(InvalidSeries::Tick);
        }
        if observation.context > 1 {
            return Err(InvalidSeries::Context);
        }
        match observation.signal {
            Signal::SimulatedMissing => explicitly_missing += 1,
            Signal::Observed(value) if !value.is_finite() => return Err(InvalidSeries::Signal),
            Signal::Observed(_) => (),
        }
    }
    let mut training = Vec::new();
    let mut holdout = Vec::new();
    for pair in series.windows(2) {
        let previous = pair[0];
        let current = pair[1];
        if let (Signal::Observed(previous), Signal::Observed(target)) =
            (previous.signal, current.signal)
        {
            let row = Row {
                tick: current.tick,
                context: f64::from(current.context),
                previous,
                target,
            };
            if current.tick < cutoff {
                training.push(row);
            } else {
                holdout.push(row);
            }
        }
    }
    Ok(Split {
        training_window: Window {
            start: 0,
            end_exclusive: cutoff,
            eligible_pairs: training.len(),
        },
        holdout_window: Window {
            start: cutoff,
            end_exclusive: series.len(),
            eligible_pairs: holdout.len(),
        },
        training,
        holdout,
        explicitly_missing,
    })
}

pub fn simulate(seed: u64, len: usize) -> Vec<Observation> {
    let mut random = SyntheticRandom(seed);
    let mut previous = 0.0;
    (0..len)
        .map(|tick| {
            let context = u8::from(random.uniform() >= 0.5);
            let value = INTERCEPT
                + CONTEXT_EFFECT * f64::from(context)
                + LAG_EFFECT * previous
                + NOISE_SD * random.normal();
            previous = value;
            let signal = if tick % 23 == 7 {
                Signal::SimulatedMissing
            } else {
                Signal::Observed(value)
            };
            Observation {
                tick,
                context,
                signal,
            }
        })
        .collect()
}

// Deterministic simulation and posterior checks only. Never use this PRNG for keys.
pub struct SyntheticRandom(pub u64);

impl SyntheticRandom {
    pub(super) fn uniform(&mut self) -> f64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        ((self.0 >> 12) as f64 + 0.5) / (1_u64 << 52) as f64
    }

    pub fn normal(&mut self) -> f64 {
        (-2.0 * self.uniform().ln()).sqrt() * (std::f64::consts::TAU * self.uniform()).cos()
    }
}
