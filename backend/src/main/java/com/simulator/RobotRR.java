package com.simulator;

public class RobotRR {
    // Limite articolare standard predefinito per giunti rotoidali attuati: [-150 [deg], +150 [deg]] in [rad]
    public static final double DEFAULT_MIN_THETA1 = Math.toRadians(-150.0);
    public static final double DEFAULT_MAX_THETA1 = Math.toRadians(150.0);
    public static final double DEFAULT_MIN_THETA2 = Math.toRadians(-150.0);
    public static final double DEFAULT_MAX_THETA2 = Math.toRadians(150.0);

    private double l1 = 1.0; // lunghezza link 1 in [m]
    private double l2 = 1.0; // lunghezza link 2 in [m]
    private boolean linksInitialized = false;

    private double theta1 = 0.0; // angolo giunto 1 in [rad]
    private double theta2 = 0.0; // angolo giunto 2 in [rad]
    private double prevTheta1 = 0.0; // angolo precedente giunto 1 in [rad]
    private double prevTheta2 = 0.0; // angolo precedente giunto 2 in [rad]
    private double targetTheta1 = 0.0; // target giunto 1 in [rad]
    private double targetTheta2 = 0.0; // target giunto 2 in [rad]

    private final double minTheta1 = DEFAULT_MIN_THETA1; // [rad]
    private final double maxTheta1 = DEFAULT_MAX_THETA1; // [rad]
    private final double minTheta2 = DEFAULT_MIN_THETA2; // [rad]
    private final double maxTheta2 = DEFAULT_MAX_THETA2; // [rad]

    // Movimento lento e realistico per osservare bene i percorsi sulle mappe
    private static final double MAX_ANGULAR_VELOCITY = 0.12; // velocità angolare massima in [rad/s]
    private static final double SMOOTHING = 0.7; // costante di smorzamento in [1/s]
    private static final double POSITION_TOLERANCE = 0.001; // soglia di arrivo in [rad]
    private static final double GRIP_PROXIMITY_THRESHOLD = 0.05; // soglia di prossimità per presa in [m]

    private double vel1 = 0.0; // [rad/s]
    private double vel2 = 0.0; // [rad/s]
    private double velX = 0.0; // [m/s]
    private double velY = 0.0; // [m/s]
    private double velEndEffector = 0.0; // [m/s]

    private double targetX = 2.0; // [m]
    private double targetY = 0.0; // [m]

    public enum GripperState {
        OPEN,
        CLOSED,
        HOLDING
    }
    private GripperState gripper = GripperState.OPEN;
    private boolean autoCloseGripperOnArrival = true;

    private double objectX = 0.0; // [m]
    private double objectY = 0.0; // [m]
    private boolean objectDetected = false;
    private boolean objectAttached = false;

    public enum ControlMode {
        DIRECT,
        INVERSE
    }
    private ControlMode mode = ControlMode.DIRECT;

    public enum MotionState {
        IDLE,
        MOVING,
        TARGET_REACHED
    }
    private MotionState motionState = MotionState.IDLE;

    public enum ElbowConfiguration {
        UP,
        DOWN
    }
    private ElbowConfiguration elbowConfiguration = ElbowConfiguration.UP;

    public RobotRR() {
        this.targetX = getEndEffectorX();
        this.targetY = getEndEffectorY();
        System.out.println("[ROBOT RR] -> modello inizializzato con successo");
    }

    /**
     * Imposta o aggiorna le lunghezze dei giunti/link (l1 [m], l2 [m]) quando la simulazione
     * è ferma o terminata (non in MOVING). Riporta il robot in stato pulito pronto per una nuova simulazione.
     */
    public synchronized boolean initializeLinkLengths(double l1, double l2) {
        if (!areFinite(l1, l2) || l1 <= 0 || l2 <= 0) return false;
        if (this.motionState == MotionState.MOVING) return false;

        this.l1 = l1;
        this.l2 = l2;
        this.linksInitialized = true;

        // Ripristina una configurazione pulita per la nuova simulazione con le nuove lunghezze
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

    /**
     * Interrompe immediatamente il movimento in corso mantenendo la posizione attuale
     * e portando lo stato del moto su IDLE.
     */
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

    /**
     * Reset completo dello stato di simulazione mantenendo le lunghezze attuali [m].
     */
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

    // status update loop (dt espresso in [s])
    public synchronized void update(double dt) {
        if (dt <= 0 || !Double.isFinite(dt)) return;

        double safeDt = Math.min(dt, 0.1);

        prevTheta1 = theta1;
        prevTheta2 = theta2;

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
                    double distToObject = Math.hypot(
                            getEndEffectorX() - objectX,
                            getEndEffectorY() - objectY
                    );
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
        if (!areFinite(targetX, targetY) || configuration == null) return false;

        double r = Math.hypot(targetX, targetY);
        if (r > l1 + l2 || r < Math.abs(l1 - l2)) return false;

        ElbowConfiguration oldConfig = this.elbowConfiguration;
        this.elbowConfiguration = configuration;

        double candidateTheta1 = computeTargetTheta1(targetX, targetY);
        double candidateTheta2 = computeTargetTheta2(targetX, targetY);

        if (candidateTheta1 < minTheta1 || candidateTheta1 > maxTheta1 || candidateTheta2 < minTheta2 || candidateTheta2 > maxTheta2) {
            this.elbowConfiguration = oldConfig;
            return false;
        }

        this.targetX = targetX;
        this.targetY = targetY;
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
        if (!areFinite(x, y)) return false;
        this.objectX = x;
        this.objectY = y;
        this.objectDetected = false;
        this.objectAttached = false;
        this.gripper = GripperState.OPEN;
        checkObjectProximity();
        return true;
    }

    public synchronized void checkObjectProximity() {
        double currentX = getEndEffectorX();
        double currentY = getEndEffectorY();
        double distance = Math.hypot(currentX - objectX, currentY - objectY); // distanza in [m]

        if (distance < GRIP_PROXIMITY_THRESHOLD) { // soglia di prossimità in [m]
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
        if (gripper == null) return;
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

    public synchronized RobotStateDTO getStateSnapshot() {
        return new RobotStateDTO(
                l1, l2,
                theta1, theta2,
                targetTheta1, targetTheta2,
                minTheta1, maxTheta1,
                minTheta2, maxTheta2,
                getEndEffectorX(), getEndEffectorY(),
                targetX, targetY,
                vel1, vel2,
                velX, velY, velEndEffector,
                gripper, mode, motionState, elbowConfiguration,
                objectX, objectY,
                objectDetected, objectAttached
        );
    }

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