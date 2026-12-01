//! QR window and fullscreen on the extended display (Area E). Commands stay thin: monitor
//! choice, strategy order, read-back, exit placement and the watcher live in `display-logic`.

pub mod commands;
pub mod driver;
pub mod fullscreen;
pub mod host;
pub mod log;
pub mod spec;
