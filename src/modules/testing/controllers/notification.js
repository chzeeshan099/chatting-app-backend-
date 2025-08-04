import { AdminNotification, Test } from "../model.js";
import mongoose from "mongoose";

// Get all notifications - paginated with enhanced user information
export const getAllNotifications = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const { type } = req.query; // Filter by type if provided

    // Build query filter
    let queryFilter = {};
    if (type && ["abuse", "general", "system"].includes(type)) {
      queryFilter.type = type;
    }

    const notifications = await AdminNotification.find(queryFilter)
      .sort({ time: -1 }) // Newest first
      .skip(skip)
      .limit(limit);

    // Enhance notifications with user details
    const enhancedNotifications = await Promise.all(
      notifications.map(async (notification) => {
        const notificationObj = notification.toObject();

        // Try to get user details if userId exists
        if (notification.userId) {
          try {
            const user = await Test.findById(notification.userId).select(
              "name username organization status"
            );
            if (user) {
              notificationObj.userDetails = {
                name: user.name,
                username: user.username,
                organization: user.organization,
                status: user.status,
              };
            }
          } catch (error) {
            console.log(`User not found for ID: ${notification.userId}`);
          }
        }

        // Add message type indicator
        if (
          notification.recipientId &&
          notification.recipientId !== "all" &&
          notification.recipientName &&
          !notification.recipientName.includes("group")
        ) {
          notificationObj.messageType = "direct";
        } else if (
          notification.recipientName &&
          (notification.recipientName.includes("group") || notification.groupId)
        ) {
          notificationObj.messageType = "group";
        } else {
          notificationObj.messageType = "broadcast";
        }

        return notificationObj;
      })
    );

    const totalNotifications =
      await AdminNotification.countDocuments(queryFilter);

    return res.status(200).json({
      success: true,
      data: enhancedNotifications,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalNotifications / limit),
        totalItems: totalNotifications,
        itemsPerPage: limit,
      },
    });
  } catch (error) {
    console.error("Error getting notifications:", error);
    return next(new Error("Failed to retrieve notifications"));
  }
};

// Mark notification as read
export const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await AdminNotification.findByIdAndUpdate(
      id,
      { read: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: notification,
    });
  } catch (error) {
    console.error("Error marking notification as read:", error);
    return next(new Error("Failed to update notification"));
  }
};

// Mark all notifications as read
export const markAllAsRead = async (req, res, next) => {
  try {
    await AdminNotification.updateMany({ read: false }, { read: true });

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Error marking all notifications as read:", error);
    return next(new Error("Failed to update notifications"));
  }
};

// Get unread notifications count
export const getUnreadCount = async (req, res, next) => {
  try {
    const count = await AdminNotification.countDocuments({ read: false });

    return res.status(200).json({
      success: true,
      count,
    });
  } catch (error) {
    console.error("Error getting unread notification count:", error);
    return next(new Error("Failed to retrieve unread notification count"));
  }
};

// Delete a notification
export const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await AdminNotification.findByIdAndDelete(id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting notification:", error);
    return next(new Error("Failed to delete notification"));
  }
};

// Get notifications by message type (direct, group, or all)
export const getNotificationsByType = async (req, res, next) => {
  try {
    const { messageType } = req.params; // 'direct', 'group', or 'all'
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    let queryFilter = {};

    if (messageType === "direct") {
      // Direct messages: recipientId is not 'all' and recipientName doesn't contain 'group'
      queryFilter = {
        $and: [
          { recipientId: { $ne: "all" } },
          { recipientName: { $not: /group/i } },
        ],
      };
    } else if (messageType === "group") {
      // Group messages: recipientName contains 'group' or has groupId
      queryFilter = {
        $or: [{ recipientName: /group/i }, { groupId: { $exists: true } }],
      };
    }
    // If messageType is 'all' or invalid, queryFilter remains empty (get all)

    const notifications = await AdminNotification.find(queryFilter)
      .sort({ time: -1 })
      .skip(skip)
      .limit(limit);

    const enhancedNotifications = await Promise.all(
      notifications.map(async (notification) => {
        const notificationObj = notification.toObject();

        if (notification.userId) {
          try {
            const user = await Test.findById(notification.userId).select(
              "name username organization status"
            );
            if (user) {
              notificationObj.userDetails = {
                name: user.name,
                username: user.username,
                organization: user.organization,
                status: user.status,
              };
            }
          } catch (error) {
            console.log(`User not found for ID: ${notification.userId}`);
          }
        }

        // Determine message type
        if (
          notification.recipientId &&
          notification.recipientId !== "all" &&
          notification.recipientName &&
          !notification.recipientName.includes("group")
        ) {
          notificationObj.messageType = "direct";
        } else if (
          notification.recipientName &&
          (notification.recipientName.includes("group") || notification.groupId)
        ) {
          notificationObj.messageType = "group";
        } else {
          notificationObj.messageType = "broadcast";
        }

        return notificationObj;
      })
    );

    const totalNotifications =
      await AdminNotification.countDocuments(queryFilter);

    return res.status(200).json({
      success: true,
      data: enhancedNotifications,
      messageType: messageType,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalNotifications / limit),
        totalItems: totalNotifications,
        itemsPerPage: limit,
      },
    });
  } catch (error) {
    console.error("Error getting notifications by type:", error);
    return next(new Error("Failed to retrieve notifications by type"));
  }
};

// Debug endpoint to check recent notifications
export const getRecentNotifications = async (req, res, next) => {
  try {
    const notifications = await AdminNotification.find()
      .sort({ time: -1 })
      .limit(5)
      .lean(); // Use lean for better performance

    // Add debug information
    const debugInfo = notifications.map((notification) => ({
      ...notification,
      debug: {
        hasUserId: !!notification.userId,
        hasUsername: !!notification.username,
        hasRecipientId: !!notification.recipientId,
        hasRecipientName: !!notification.recipientName,
        hasGroupId: !!notification.groupId,
        hasGroupName: !!notification.groupName,
        messageType:
          notification.recipientId &&
          notification.recipientId !== "all" &&
          notification.recipientName &&
          !notification.recipientName.includes("group")
            ? "direct"
            : notification.recipientName &&
                (notification.recipientName.includes("group") ||
                  notification.groupId)
              ? "group"
              : "broadcast",
      },
    }));

    return res.status(200).json({
      success: true,
      data: debugInfo,
      message: "Recent notifications with debug info",
    });
  } catch (error) {
    console.error("Error getting recent notifications:", error);
    return next(new Error("Failed to retrieve recent notifications"));
  }
};

export default {
  getAllNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  deleteNotification,
  getNotificationsByType,
  getRecentNotifications,
};
