package com.simulator;

/**
 * Data Transfer Object (DTO) immutabile che rappresenta una fotografia
 * completa e coerente dello stato del manipolatore 2R in un dato istante.
 * Viene serializzato direttamente in JSON da Gson per il frontend.
 */
public class RobotStateDTO {
    public final String type = "STATE";

    // Parametri geometrici dei link in [m]
    public final double l1;
    public final double l2;

    // Variabili di giunto attuali e target in [rad]
    public final double theta1;
    public final double theta2;
    public final double targetTheta1;
    public final double targetTheta2;

    // Limiti articolari in [rad]
    public final double minTheta1;
    public final double maxTheta1;
    public final double minTheta2;
    public final double maxTheta2;

    // Posizione end-effector e target cartesiano in [m]
    public final double endEffectorX;
    public final double endEffectorY;
    public final double targetX;
    public final double targetY;

    // Velocità articolari in [rad/s] e cartesiane in [m/s]
    public final double vel1;
    public final double vel2;
    public final double velX;
    public final double velY;
    public final double endEffectorVel;

    // Stati logici del robot
    public final RobotRR.GripperState gripper;
    public final RobotRR.ControlMode mode;
    public final RobotRR.MotionState motionState;
    public final RobotRR.ElbowConfiguration elbowConfiguration;

    // Stato dell'oggetto nello spazio di lavoro (coordinate in [m])
    public final double objectX;
    public final double objectY;
    public final boolean objectDetected;
    public final boolean objectAttached;

    public RobotStateDTO(
            double l1, double l2,
            double theta1, double theta2,
            double targetTheta1, double targetTheta2,
            double minTheta1, double maxTheta1,
            double minTheta2, double maxTheta2,
            double endEffectorX, double endEffectorY,
            double targetX, double targetY,
            double vel1, double vel2,
            double velX, double velY, double endEffectorVel,
            RobotRR.GripperState gripper,
            RobotRR.ControlMode mode,
            RobotRR.MotionState motionState,
            RobotRR.ElbowConfiguration elbowConfiguration,
            double objectX, double objectY,
            boolean objectDetected, boolean objectAttached) {
        this.l1 = l1;
        this.l2 = l2;
        this.theta1 = theta1;
        this.theta2 = theta2;
        this.targetTheta1 = targetTheta1;
        this.targetTheta2 = targetTheta2;
        this.minTheta1 = minTheta1;
        this.maxTheta1 = maxTheta1;
        this.minTheta2 = minTheta2;
        this.maxTheta2 = maxTheta2;
        this.endEffectorX = endEffectorX;
        this.endEffectorY = endEffectorY;
        this.targetX = targetX;
        this.targetY = targetY;
        this.vel1 = vel1;
        this.vel2 = vel2;
        this.velX = velX;
        this.velY = velY;
        this.endEffectorVel = endEffectorVel;
        this.gripper = gripper;
        this.mode = mode;
        this.motionState = motionState;
        this.elbowConfiguration = elbowConfiguration;
        this.objectX = objectX;
        this.objectY = objectY;
        this.objectDetected = objectDetected;
        this.objectAttached = objectAttached;
    }
}