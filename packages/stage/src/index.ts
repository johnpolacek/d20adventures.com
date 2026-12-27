// Stageview: the painted 3D encounter stage..

export { DEFAULT_FLAGS, type Flags, TIER_NAMES, TIERS, type TierName } from "./quality"
export { AFTERMATH_TIER, type AftermathSpec, type AftermathTierConfig, type LastingMagic } from "./lasting-magic"
export type { BodyAct, BodyEvent, EffectEvent, EffectKind, Element, PropKind, SoundCue, Voice } from "./effects"
export { SOUND_CUES } from "./effects"
export type { FigureCondition } from "./figures/conditions"
export { UNIT_RING_COLORS, type GroundMark, type GroundPoint, type GroundRingRole } from "./ground-marks"
export type { Surface } from "./surface"
export { type Field, type Surface as SdfSurface, surfaceGeometry, surfaceOf } from "./kit/surface"
export { CAMERA_NEAREST, FULL_FRAME_MM, fovToLens, lensFov, orbitCamera, type OrbitControlsLike, pushCamera } from "./kit/camera"
export {
  attachCameraKeys,
  CAMERA_KEY_CODES,
  CAMERA_KEYS_HINT,
  CAMERA_KEYS_HINT_NO_LR_ARROWS,
  createCameraKeyTracker,
  stepCameraKeys,
  stepTripodKeys,
  type CameraKeyFilter,
  type CameraKeysControlsLike,
  type CameraKeyStepOptions,
  type CameraKeyTracker,
  type CameraKeyTrackerOptions,
  type TripodKeyHandlers,
} from "./kit/camera-keys"
export { buildSetGeometry, parseSet, populateCrowd, SetBuildError } from "./spec/build"
export { AMBIENCE_BEDS, type AmbienceBed, LIMITS, type SetSpec, type SetSpecInput, setSpecSchema } from "./spec/set"
export { type StagingSpec, type StagingSpecInput, stagingSpecSchema } from "./spec/staging"
export {
  evaluateStoryLighting,
  inferSetTimeOfDay,
  phaseAt,
  STORY_LIGHT_SLOTS,
  StoryLightingController,
  type EvaluatedStoryLighting,
  type SetTimeBaseline,
  type StoryLightKind,
  type StoryLightingState,
  type StoryLightSource,
  type TimePhase,
} from "./story-lighting"
export { createStage, defaultCrowdLibrary, shadowNormalBias, type PickedTarget, Stage, type StageHotspot, type StageHotspotKind, type StageOptions, type StageStats } from "./stage"
export { StageVR, vrSupported, type VRCameraMode, type VROptions, type VRReport, type VRStanding } from "./vr"
export { drawVRBoard, hitTestVRBoard, layoutVRBoard, wrapText, type VRBoardButton, type VRBoardLayout, type VRBoardLook, type VRBoardState, type VRBoardTab } from "./vr-board"
export { VRLoadingSanctuary } from "./vr-loading"
