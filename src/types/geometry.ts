export type RoomType =
  | "ENTRY"
  | "LIVING"
  | "DINING"
  | "KITCHEN"
  | "MASTER_BED"
  | "BEDROOM"
  | "BATHROOM"
  | "BALCONY"
  | "HALLWAY"
  | "POOJA";

export type OpeningType = "door" | "window" | "balcony_slider" | "arch";

export interface WallSegment {
  id: string;
  start: [number, number]; // [x, z] in meters
  end: [number, number];
  thicknessM: number; // 0.23 exterior, 0.12 interior
  isExterior: boolean;
}

export interface Opening {
  id: string;
  type: OpeningType;
  wallId: string;
  offsetM: number; // distance along wall from start -> end
  widthM: number; // e.g. 0.9 door, 1.8 window
  heightM: number; // e.g. 2.1 door, 1.4 window
  sillM: number; // 0 for doors, 0.9 for windows
}

export interface RoomZone {
  id: string;
  label: string; // e.g. "Master Bedroom"
  type: RoomType;
  polygon: Array<[number, number]>; // ordered vertices [x, z] in meters
  center: [number, number];
  focalPoint: [number, number]; // camera gently looks here inside room
  areaSqFt?: number;
}

export interface PlanGeometry {
  unitLabel: string;
  ceilingHeightM: number; // default 3.0
  widthM: number;
  depthM: number;
  walls: WallSegment[];
  openings: Opening[];
  rooms: RoomZone[];
  tourOrder: string[]; // ordered room IDs
}

export interface TourWaypoint {
  roomId: string;
  position: [number, number, number];
  lookAt: [number, number, number];
}
