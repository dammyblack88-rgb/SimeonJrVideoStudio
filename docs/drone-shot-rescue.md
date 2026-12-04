# Drone Shot Rescue

Drone Shot Rescue is an editorial workspace for fake drone shots and overhead
footage. It is not a genuine aerial reconstruction service. Missing perspective
and subjects cannot be inferred from the source.

## Presets

- Cinematic Aerial Reveal
- Smooth Overhead
- Sports Field Flyover
- Slow Cinematic Orbit
- Wide Establishing Shot
- Top-View Correction

Presets are bounded treatment defaults. Users retain final control over
stabilisation, crop, rotation, scale, perspective, speed and keyframes.

## Local processing

The shared treatment contract is in
`src/shared/droneShotRescue.ts`. FFmpeg filter execution stays in the main
process. Stabilisation can use `vidstabdetect` and `vidstabtransform`; rotation,
crop, scale and speed compile as real FFmpeg filters. The original imported
recording remains untouched.

Perspective correction is only a supported geometric transform. It does not
invent subject detail or reconstruct a missing aerial viewpoint.

## Real treatment rendering

The main process provides a bounded FFmpeg treatment job. Stabilisation uses
`vidstabdetect` followed by `vidstabtransform`. The selected range is also
processed with crop, rotation, scale and speed controls when requested.

The job reports running, completed, failed or cancelled state. Successful MP4
files are new outputs under Electron `userData`; they do not replace or modify
the imported source. Cancellation stops the process and temporary transform
files are removed.

## Segment selection

Selection modes are `BEST MOMENTS`, `CINEMATIC AERIAL` and `SPORTS ACTION`.
Rankings consume local measurements supplied by the analysis pipeline:

- stability
- sharpness
- exposure
- composition
- subject visibility
- camera movement
- sports activity

Segments preserve source start/end timestamps. Overlapping segments and exact
duplicate measurement fingerprints are excluded. Optional vision-model evidence
must be reported separately; unsupported semantic detections must not be labelled
as measured facts.

Approved selections are reviewable timeline ranges. They are not original
recording deletion, automatic replacement or unreviewed mutation.
