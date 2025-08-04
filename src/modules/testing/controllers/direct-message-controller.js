import directMessageService from "../services/direct-message-service.js";
import testingServices from "../services.js";
import { AdminNotification } from "../model.js";
import profanity from "leo-profanity";

// Get conversation between two users
export const getConversation = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user.id;
    const { limit = 50, skip = 0 } = req.query;

    // Don't allow self-chat
    if (userId === currentUserId) {
      return res.status(400).json({ message: "Cannot chat with yourself" });
    }

    // Check if the other user exists
    const otherUser = await testingServices.findUserById(userId);
    if (!otherUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Get messages
    const messages = await directMessageService.getConversation(
      currentUserId,
      userId,
      parseInt(limit),
      parseInt(skip)
    );

    // Mark messages from the other user as read
    await directMessageService.markMessagesAsRead(userId, currentUserId);

    res.status(200).json({
      messages,
      user: {
        id: otherUser._id,
        name: otherUser.name,
        username: otherUser.username,
        status: otherUser.status,
      },
    });
  } catch (error) {
    console.error("Error getting conversation:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get all users the current user has chatted with
export const getChatContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const contacts = await directMessageService.getChatContacts(userId);

    res.status(200).json({ contacts });
  } catch (error) {
    console.error("Error getting chat contacts:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get unread message count
export const getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;
    const count = await directMessageService.getUnreadCount(userId);

    res.status(200).json({ unreadCount: count });
  } catch (error) {
    console.error("Error getting unread count:", error);
    res.status(500).json({ message: error.message });
  }
};

// Send a direct message to another user
export const sendMessage = async (req, res) => {
  try {
    const { receiverId, text } = req.body;
    const senderId = req.user.id;

    if (!receiverId || !text) {
      return res
        .status(400)
        .json({ message: "Receiver ID and message text are required" });
    }

    // Check if the receiver exists
    const receiver = await testingServices.findUserById(receiverId);
    if (!receiver) {
      return res.status(404).json({ message: "Receiver not found" });
    }

    // Don't allow self-messaging
    if (senderId === receiverId) {
      return res
        .status(400)
        .json({ message: "Cannot send message to yourself" });
    }

    // Get sender details
    const sender = await testingServices.findUserById(senderId);

    // Create message data
    const messageData = {
      senderId,
      senderName: sender.username || sender.name,
      receiverId,
      receiverName: receiver.username || receiver.name,
      text,
      status: "sent",
    }; // Save the message
    const newMessage =
      await directMessageService.sendDirectMessage(messageData);

    // Create admin notification for direct message monitoring
    const hasProfanity = profanity.check(text);
    const notificationType = hasProfanity ? "abuse" : "general";
    const notificationMessage = hasProfanity
      ? `User '${sender.username || sender.name}' sent a direct message with bad language to '${receiver.username || receiver.name}': '${text}'`
      : `User '${sender.username || sender.name}' sent a direct message to '${receiver.username || receiver.name}': '${text}'`;

    const adminNotification = new AdminNotification({
      message: notificationMessage,
      userId: senderId,
      username: sender.username || sender.name,
      text,
      recipientId: receiverId,
      recipientName: receiver.username || receiver.name,
      time: new Date(),
      type: notificationType,
    });
    await adminNotification.save();

    // Get io instance to emit the message in real-time if available
    const io = req.app.locals.io;
    if (io) {
      // Emit the chat message
      io.emit("chatMessage", {
        userId: senderId,
        username: sender.username || sender.name,
        text,
        recipientId: receiverId,
        recipient: receiver.username || receiver.name,
        time: new Date(),
      });

      // Emit admin notification
      io.emit("adminNotification", {
        message: notificationMessage,
        userId: senderId,
        username: sender.username || sender.name,
        text,
        recipientId: receiverId,
        recipientName: receiver.username || receiver.name,
        time: new Date(),
        type: notificationType,
      });
    }

    res.status(201).json({
      message: "Message sent successfully",
      data: newMessage,
    });
  } catch (error) {
    console.error("Error sending message:", error);
    res.status(500).json({ message: error.message });
  }
};
export const getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50, skip = 0 } = req.query;

    // Get all messages sent to or from the current user
    const messages = await directMessageService.getUserMessages(
      userId,
      parseInt(limit),
      parseInt(skip)
    );

    res.status(200).json({
      message: "Messages retrieved successfully",
      data: messages,
    });
  } catch (error) {
    console.error("Error getting messages:", error);
    res.status(500).json({ message: error.message });
  }
};
export default {
  getConversation,
  getChatContacts,
  getUnreadCount,
  sendMessage,
  getMessages,
};
