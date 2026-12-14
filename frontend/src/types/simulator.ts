// Navigation tabs across the NEXUS 2R dashboard
export type TabId = 'setup' | 'simulation' | 'data' | 'more';

export type ControlMode = string;
export type MotionState = string;
export type GripperState = 'OPEN' | 'CLOSED' | 'HOLDING' | string;
export type ElbowConfig = 'UP' | 'DOWN';

// Supported command payloads sent to the Java WebSocket backend
export type ServerCommandType =
  | 'INIT_ROBOT'
  | 'DIRECT_KINEMATICS'
  | 'INVERSE_KINEMATICS'
  | 'SET_GRIPPER'
  | 'PLACE_OBJECT'
  | 'RELEASE_OBJECT'
  | 'GET_STATE';

// Real-time telemetry payload broadcast by the simulator
export interface RobotStateDTO {
  type: 'STATE';

  l1: number; 
  l2: number; 
  theta1: number; 
  theta2: number; 
  targetTheta1: number; 
  targetTheta2: number; 
  minTheta1: number;
  maxTheta1: number;
  minTheta2: number;
  maxTheta2: number;
  endEffectorX: number; 
  endEffectorY: number; 
  targetX: number; 
  targetY: number; 
  vel1: number; 
  vel2: number; 
  velX: number; 
  velY: number; 
  endEffectorVel: number; 
  gripper: GripperState;
  mode: ControlMode;
  motionState: MotionState;
  elbowConfiguration: ElbowConfig | string;
  objectX: number;
  objectY: number;
  objectDetected: boolean;
  objectAttached: boolean;
}

export interface ServerErrorMessage {
  type: 'ERROR';
  message: string;
}

// Outbound command schema serialized to JSON over WebSocket
export interface CommandMessage {
  type: ServerCommandType | string;
  l1?: number;
  l2?: number;
  theta1?: number;
  theta2?: number;
  x?: number;
  y?: number;
  elbow?: ElbowConfig;
  gripper?: 'OPEN' | 'CLOSED';
}