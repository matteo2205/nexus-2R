package com.simulator;

public class RobotRR {
    // default joint limits [-150 deg, +150 deg]
    public static final double DEFAULT_MIN_THETA1 = Math.toRadians(-150.0);
    public static final double DEFAULT_MAX_THETA1 = Math.toRadians(150.0);
    public static final double DEFAULT_MIN_THETA2 = Math.toRadians(-150.0);
    public static final double DEFAULT_MAX_THETA2 = Math.toRadians(150.0);

    // link lenght [m]
    private double l1 = 1.0; 
    private double l2 = 1.0; 
    // tracks whether link lengths were explicitly initialized
    private boolean linksInitialized = false;

    // angle of joint [rad]
    private double theta1 = 0.0; 
    private double theta2 = 0.0; 
    // previous angle of joint [rad]
    private double prevTheta1 = 0.0; 
    private double prevTheta2 = 0.0; 
    // goal joint angle [rad]
    private double targetTheta1 = 0.0; 
    private double targetTheta2 = 0.0; 

    // instance lower joint limit
    private final double minTheta1 = DEFAULT_MIN_THETA1; 
    private final double maxTheta1 = DEFAULT_MAX_THETA1; 
    private final double minTheta2 = DEFAULT_MIN_THETA2; 
    private final double maxTheta2 = DEFAULT_MAX_THETA2; 

    // slow realistic motion for map trajectory observation
    private static final double MAX_ANGULAR_VELOCITY = 0.12; // angular speed [rad/s]
    private static final double SMOOTHING = 0.7; // smoothing rate constant [1/s]
    private static final double POSITION_TOLERANCE = 0.001; // angular arrival deadband [rad]
    private static final double GRIP_PROXIMITY_THRESHOLD = 0.05; // cartesian proximity radius [m]

    // current angular velocity of joint [rad/s]
    private double vel1 = 0.0; 
    private double vel2 = 0.0; 
    // current end-effector cartesian velocity [m/s]
    private double velX = 0.0; 
    private double velY = 0.0; 
    private double velEndEffector = 0.0;

    // target end-effector coordinate
    private double targetX = 2.0; 
    private double targetY = 0.0; 

    public enum GripperState {
        OPEN,
        CLOSED, // closed without holding an object
        HOLDING // closed and actively holding an object
    }
    private GripperState gripper = GripperState.OPEN; // initially set as open
    private boolean autoCloseGripperOnArrival = true; // automatically set as closed when target is reached

    private double objectX = 0.0; // [m]
    private double objectY = 0.0; // [m]

    private boolean objectDetected = false; // true when end-effector is within GRIP_PROXIMITY_THRESHOLD of the object
    private boolean objectAttached = false; // true when the object is grasped and carried by the end-effector

    public enum ControlMode {
        DIRECT,
        INVERSE
    }
    private ControlMode mode = ControlMode.DIRECT; // initially set as direct mode

    // define the state of the manipulator 
    public enum MotionState { 
        IDLE, // no active motion
        MOVING, // in motion
        TARGET_REACHED 
    }
    private MotionState motionState = MotionState.IDLE; // initially set in idle state

    public enum ElbowConfiguration {
        UP,
        DOWN
    }
    private ElbowConfiguration elbowConfiguration = ElbowConfiguration.UP; // initially set in up elbow configuration

    public RobotRR() {
        this.targetX = getEndEffectorX();
        this.targetY = getEndEffectorY();
        System.out.println("[ROBOT RR] -> modello inizializzato con successo");
    }

    public synchronized boolean initializeLinkLengths(double l1, double l2) {
        if (!areFinite(l1, l2) || l1 <= 0 || l2 <= 0) return false; // rejects NaN/Inf or non-positive link lengths
        if (this.motionState == MotionState.MOVING) return false; // prevents changing geometry mid-motion

        this.l1 = l1;
        this.l2 = l2;
        this.linksInitialized = true; // marks link lengths as explicitly initialized

        // reset to clean configuration for new run
        this.theta1 = 0.0;
        this.theta2 = 0.0;
        this.prevTheta1 = 0.0;
        this.prevTheta2 = 0.0;
        this.targetTheta1 = 0.0;
        this.targetTheta2 = 0.0;
        this.vel1 = 0.0;
        this.vel2 = 0.0;
        this.velX = 0.0;
        this.velY = 0.0;
        this.velEndEffector = 0.0;
        this.targetX = getEndEffectorX();
        this.targetY = getEndEffectorY();
        this.motionState = MotionState.IDLE;
        this.objectAttached = false;
        this.objectDetected = false;
        if (this.gripper == GripperState.HOLDING) {
            this.gripper = GripperState.OPEN;
        }

        checkObjectProximity();
        return true;
    }

    // transition to idle state
    public synchronized void stopSimulation() {
        this.targetTheta1 = this.theta1;
        this.targetTheta2 = this.theta2;
        this.vel1 = 0.0;
        this.vel2 = 0.0;
        this.velX = 0.0;
        this.velY = 0.0;
        this.velEndEffector = 0.0;
        this.targetX = getEndEffectorX();
        this.targetY = getEndEffectorY();
        this.motionState = MotionState.IDLE;
        checkObjectProximity();
    }

    // full state reset while keeping l1 and l2
    public synchronized void resetSimulation() {
        this.theta1 = 0.0;
        this.theta2 = 0.0;
        this.prevTheta1 = 0.0;
        this.prevTheta2 = 0.0;
        this.targetTheta1 = 0.0;
        this.targetTheta2 = 0.0;
        this.vel1 = 0.0;
        this.vel2 = 0.0;
        this.velX = 0.0;
        this.velY = 0.0;
        this.velEndEffector = 0.0;
        this.targetX = getEndEffectorX();
        this.targetY = getEndEffectorY();
        this.motionState = MotionState.IDLE;
        this.objectAttached = false;
        this.objectDetected = false;
        this.gripper = GripperState.OPEN;
        checkObjectProximity();
    }

    // status update loop (dt in [s])
    public synchronized void update(double dt) {
        if (dt <= 0 || !Double.isFinite(dt)) return;

        double safeDt = Math.min(dt, 0.1);

        prevTheta1 = theta1;
        prevTheta2 = theta2;

        // absolute angle error
        double angleError1 = Math.abs(targetTheta1 - theta1);
        double angleError2 = Math.abs(targetTheta2 - theta2);

        if (angleError1 < POSITION_TOLERANCE && angleError2 < POSITION_TOLERANCE) {
            theta1 = targetTheta1;
            theta2 = targetTheta2;
            vel1 = 0.0;
            vel2 = 0.0;
            velX = 0.0;
            velY = 0.0;
            velEndEffector = 0.0;
            if (motionState == MotionState.MOVING) {
                motionState = MotionState.TARGET_REACHED;
                if (autoCloseGripperOnArrival && !objectAttached) {
                    double distToObject = Math.hypot(getEndEffectorX() - objectX, getEndEffectorY() - objectY);
                    if (distToObject < GRIP_PROXIMITY_THRESHOLD) {
                        this.gripper = GripperState.CLOSED;
                    }
                }
            }
        } else {
            motionState = MotionState.MOVING;

            double alpha = 1.0 - Math.exp(-SMOOTHING * safeDt);
            double delta1 = (targetTheta1 - theta1) * alpha;
            double delta2 = (targetTheta2 - theta2) * alpha;

            double maxStep = MAX_ANGULAR_VELOCITY * safeDt;
            // smoothed angular step candidate
            delta1 = Math.max(-maxStep, Math.min(maxStep, delta1));
            delta2 = Math.max(-maxStep, Math.min(maxStep, delta2));

            theta1 += delta1;
            theta2 += delta2;

            vel1 = (theta1 - prevTheta1) / safeDt;
            vel2 = (theta2 - prevTheta2) / safeDt;

            velX = (getEndEffectorX() - getPreviousX()) / safeDt;
            velY = (getEndEffectorY() - getPreviousY()) / safeDt;
            velEndEffector = Math.hypot(velX, velY);
        }

        if (mode == ControlMode.DIRECT) {
            this.targetX = l1 * Math.cos(targetTheta1) + l2 * Math.cos(targetTheta1 + targetTheta2);
            this.targetY = l1 * Math.sin(targetTheta1) + l2 * Math.sin(targetTheta1 + targetTheta2);
        }

        checkObjectProximity();

        if (objectAttached) {
            objectX = getEndEffectorX();
            objectY = getEndEffectorY();
        }
    }

    public synchronized boolean setDirectKinematics(double targetT1, double targetT2) {
        // check limits
        if (!areFinite(targetT1, targetT2)) return false;
        if (targetT1 < minTheta1 || targetT1 > maxTheta1 || targetT2 < minTheta2 || targetT2 > maxTheta2) {
            return false;
        }

        this.mode = ControlMode.DIRECT;
        this.targetTheta1 = targetT1;
        this.targetTheta2 = targetT2;
        this.targetX = l1 * Math.cos(targetT1) + l2 * Math.cos(targetT1 + targetT2);
        this.targetY = l1 * Math.sin(targetT1) + l2 * Math.sin(targetT1 + targetT2);
        this.motionState = MotionState.MOVING;
        return true;
    }

    public synchronized boolean setInverseKinematics(double targetX, double targetY, ElbowConfiguration configuration) {
        // validates coordinates
        if (!areFinite(targetX, targetY) || configuration == null) return false;

        double r = Math.hypot(targetX, targetY);
        if (r > l1 + l2 || r < Math.abs(l1 - l2)) return false; // checks workspace reachability

        ElbowConfiguration oldConfig = this.elbowConfiguration;
        this.elbowConfiguration = configuration;

        // computes candidate angle [rad]
        double candidateTheta1 = computeTargetTheta1(targetX, targetY);
        double candidateTheta2 = computeTargetTheta2(targetX, targetY);

        // limit check -> restores prior elbowConfiguration if out of bounds
        if (candidateTheta1 < minTheta1 || candidateTheta1 > maxTheta1 || candidateTheta2 < minTheta2 || candidateTheta2 > maxTheta2) {
            this.elbowConfiguration = oldConfig;
            return false;
        }

        // stores target cartesian coordinate [m]
        this.targetX = targetX;
        this.targetY = targetY;
        // set solved target [m]
        this.targetTheta1 = candidateTheta1;
        this.targetTheta2 = candidateTheta2;
        this.mode = ControlMode.INVERSE;
        this.motionState = MotionState.MOVING;
        return true;
    }

    public synchronized boolean setInverseKinematics(double targetX, double targetY) {
        return setInverseKinematics(targetX, targetY, ElbowConfiguration.UP);
    }

    private double computeTargetTheta2(double x, double y) {
        double cosTheta2 = (x * x + y * y - l1 * l1 - l2 * l2) / (2 * l1 * l2);
        cosTheta2 = Math.max(-1.0, Math.min(1.0, cosTheta2));
        double sinTheta2 = Math.sqrt(1.0 - cosTheta2 * cosTheta2);
        if (elbowConfiguration == ElbowConfiguration.DOWN) {
            sinTheta2 = -sinTheta2;
        }
        return Math.atan2(sinTheta2, cosTheta2);
    }

    private double computeTargetTheta1(double x, double y) {
        double cosTheta2 = (x * x + y * y - l1 * l1 - l2 * l2) / (2 * l1 * l2);
        cosTheta2 = Math.max(-1.0, Math.min(1.0, cosTheta2));
        double sinTheta2 = Math.sqrt(1.0 - cosTheta2 * cosTheta2);
        if (elbowConfiguration == ElbowConfiguration.DOWN) {
            sinTheta2 = -sinTheta2;
        }
        return Math.atan2(y, x) - Math.atan2(l2 * sinTheta2, l1 + l2 * cosTheta2);
    }

    public synchronized boolean placeObject(double x, double y) {
        if (!areFinite(x, y)) return false; // check input

        this.objectX = x;
        this.objectY = y;
        this.objectDetected = false;
        this.objectAttached = false;
        this.gripper = GripperState.OPEN;
        checkObjectProximity();
        return true;
    }

    public synchronized void checkObjectProximity() {
        // current end-effector coordinate [m]
        double currentX = getEndEffectorX();
        double currentY = getEndEffectorY();

        // cartesian distance to object [m]
        double distance = Math.hypot(currentX - objectX, currentY - objectY); 

        // evaluates proximity detection 
        if (distance < GRIP_PROXIMITY_THRESHOLD) { 
            objectDetected = true;
            if (gripper == GripperState.CLOSED && !objectAttached) {
                objectAttached = true;
                gripper = GripperState.HOLDING;
            }
        } else {
            if (!objectAttached) {
                objectDetected = false;
            }
        }
    }

    public synchronized void releaseObject() {
        if (objectAttached) {
            objectAttached = false;
            objectDetected = false;
            gripper = GripperState.OPEN;
        } else {
            gripper = GripperState.OPEN;
        }
    }

    public synchronized void setGripper(GripperState gripper) {
        if (gripper == null) return; // ignores null input

        if (gripper == GripperState.OPEN) {
            releaseObject();
        } else if (gripper == GripperState.CLOSED) {
            if (!objectAttached) {
                this.gripper = GripperState.CLOSED;
                checkObjectProximity();
            }
        }
    }

    public synchronized void setAutoCloseGripperOnArrival(boolean autoCloseGripperOnArrival) {
        this.autoCloseGripperOnArrival = autoCloseGripperOnArrival;
    }

    public synchronized boolean isAutoCloseGripperOnArrival() {
        return autoCloseGripperOnArrival;
    }

    // builds an immutable/snapshot DTO of full robot & object state
    public synchronized RobotStateDTO getStateSnapshot() {
        return new RobotStateDTO(
                l1, l2, // link lenghts [m]
                theta1, theta2, // current joint angles [rad]
                targetTheta1, targetTheta2, // target joint angles [rad]
                minTheta1, maxTheta1, // joint limits [rad]
                minTheta2, maxTheta2, // joint limits [rad]
                getEndEffectorX(), getEndEffectorY(), // current end-effector position [m]
                targetX, targetY, // target cartesian position [m]
                vel1, vel2, // joint angular velocity [m]
                velX, velY, velEndEffector, // end-effector velocity [m/s]
                gripper, mode, motionState, elbowConfiguration,
                objectX, objectY, // object coordinate [m]
                objectDetected, objectAttached
        );
    }

    // checking input
    private boolean areFinite(double... values) {
        for (double v : values) {
            if (!Double.isFinite(v)) return false;
        }
        return true;
    }

    public synchronized double getEndEffectorX() {
        return l1 * Math.cos(theta1) + l2 * Math.cos(theta1 + theta2);
    }

    public synchronized double getEndEffectorY() {
        return l1 * Math.sin(theta1) + l2 * Math.sin(theta1 + theta2);
    }

    private double getPreviousX() {
        return l1 * Math.cos(prevTheta1) + l2 * Math.cos(prevTheta1 + prevTheta2);
    }

    private double getPreviousY() {
        return l1 * Math.sin(prevTheta1) + l2 * Math.sin(prevTheta1 + prevTheta2);
    }

    public synchronized boolean areLinksInitialized() { return linksInitialized; }
    public synchronized double getL1() { return l1; }
    public synchronized double getL2() { return l2; }
    public synchronized double getTheta1() { return theta1; }
    public synchronized double getTheta2() { return theta2; }
    public synchronized double getTargetTheta1() { return targetTheta1; }
    public synchronized double getTargetTheta2() { return targetTheta2; }
    public synchronized double getTargetX() { return targetX; }
    public synchronized double getTargetY() { return targetY; }
    public synchronized double getVel1() { return vel1; }
    public synchronized double getVel2() { return vel2; }
    public synchronized double getVelX() { return velX; }
    public synchronized double getVelY() { return velY; }
    public synchronized double getEndEffectorVel() { return velEndEffector; }
    public synchronized GripperState getGripper() { return gripper; }
    public synchronized MotionState getMotionState() { return motionState; }
    public synchronized boolean isObjectDetected() { return objectDetected; }
    public synchronized boolean isObjectAttached() { return objectAttached; }
    public synchronized double getObjectX() { return objectX; }
    public synchronized double getObjectY() { return objectY; }
    public synchronized ControlMode getMode() { return mode; }
    public synchronized ElbowConfiguration getElbowConfiguration() { return elbowConfiguration; }
}