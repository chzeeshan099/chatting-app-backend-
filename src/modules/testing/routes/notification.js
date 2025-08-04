import express from "express";
import notificationController from "../controllers/notification.js";

const router = express.Router();

// Get all notifications with pagination
router.get("/", notificationController.getAllNotifications);

// Get recent notifications with debug info
router.get("/debug", notificationController.getRecentNotifications);

// Get notifications by type (direct/group/all)
router.get("/type/:messageType", notificationController.getNotificationsByType);

// Get unread notifications count
router.get("/unread-count", notificationController.getUnreadCount);

// Mark all notifications as read
router.put("/mark-all-read", notificationController.markAllAsRead);

// Mark a specific notification as read
router.put("/:id/mark-read", notificationController.markAsRead);

// Delete a notification
router.delete("/:id", notificationController.deleteNotification);

export default router;
