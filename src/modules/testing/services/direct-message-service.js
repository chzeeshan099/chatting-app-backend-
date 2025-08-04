import DirectMessage from "../models/direct-message-model.js";
import { Test } from "../model.js";
import mongoose from "mongoose";

// Send a direct message from one user to another
const sendDirectMessage = async (messageData) => {
  try {
    const newMessage = await DirectMessage.create(messageData);
    return newMessage;
  } catch (error) {
    throw new Error(`Error sending direct message: ${error.message}`);
  }
};

// Get conversation between two users
const getConversation = async (userId1, userId2, limit = 50, skip = 0) => {
  try {
    // We need to query for messages where either user is sender and the other is receiver
    const conversation = await DirectMessage.find({
      $or: [
        { senderId: userId1, receiverId: userId2 },
        { senderId: userId2, receiverId: userId1 },
      ],
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return conversation;
  } catch (error) {
    throw new Error(`Error retrieving conversation: ${error.message}`);
  }
};

// Mark messages as read
const markMessagesAsRead = async (senderId, receiverId) => {
  try {
    // Update all unread messages from sender to receiver
    const result = await DirectMessage.updateMany(
      {
        senderId: senderId,
        receiverId: receiverId,
        readAt: null,
      },
      {
        $set: {
          readAt: new Date(),
          status: "read",
        },
      }
    );
    return result;
  } catch (error) {
    throw new Error(`Error marking messages as read: ${error.message}`);
  }
};

// Get all users a user has chatted with (for contacts/recent chats)
const getChatContacts = async (userId) => {
  try {
    // Find all distinct users this person has chatted with
    const sentToUsers = await DirectMessage.distinct("receiverId", {
      senderId: userId,
    });

    const receivedFromUsers = await DirectMessage.distinct("senderId", {
      receiverId: userId,
    });

    // Combine unique IDs
    const contactIds = [...new Set([...sentToUsers, ...receivedFromUsers])];

    // Get user details for these contacts
    const contacts = await Test.find({
      _id: { $in: contactIds },
    }).select("_id name username status");

    return contacts;
  } catch (error) {
    throw new Error(`Error getting chat contacts: ${error.message}`);
  }
};

// Get unread message count for a user
const getUnreadCount = async (userId) => {
  try {
    const count = await DirectMessage.countDocuments({
      receiverId: userId,
      readAt: null,
    });
    return count;
  } catch (error) {
    throw new Error(`Error getting unread message count: ${error.message}`);
  }
};
const getUserMessages = async (userId, limit = 50, skip = 0) => {
  try {
    // Find messages where the user is either sender or receiver
    const messages = await DirectMessage.find({
      $or: [
        { senderId: userId },
        { receiverId: userId }
      ]
    })
    .sort({ createdAt: -1 }) // Sort by newest first
    .skip(skip)
    .limit(limit);
    
    return messages;
  } catch (error) {
    throw new Error(`Error fetching user messages: ${error.message}`);
  }
};
export default {
  sendDirectMessage,
  getConversation,
  markMessagesAsRead,
  getChatContacts,
  getUnreadCount,
  getUserMessages
};
