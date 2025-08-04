import groupService from "../services/group-service.js";
import testingServices from "../services.js";
import {
  createGroupValidation,
  addGroupMemberValidation,
  removeGroupMemberValidation,
  updateMemberRoleValidation,
  sendGroupMessageValidation,
  leaveGroupValidation,
  deleteGroupValidation,
  renameGroupValidation,
  transferOwnershipValidation,
} from "../validation/group-validation.js";

// Create a new group
export const createGroup = async (req, res) => {
  try {
    const { name, description, members = [] } = req.body;
    const userId = req.user.id; // From auth middleware

    // Validate input
    const { error } = createGroupValidation({ name, description, members });
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    // Remove duplicates and filter out creator from members list
    const uniqueMembers = [
      ...new Set(members.filter((memberId) => memberId !== userId)),
    ]; // Validate that all specified members exist
    const memberValidationPromises = uniqueMembers.map(async (memberId) => {
      try {
        const user = await testingServices.findUserById(memberId);
        if (!user) {
          throw new Error(`User with ID ${memberId} not found`);
        }
        return {
          userId: memberId,
          username:
            user.username || user.name || user.email?.split("@")[0] || "User",
          role: "member",
          addedBy: userId,
        };
      } catch (err) {
        throw new Error(`Invalid member ID ${memberId}: ${err.message}`);
      }
    });

    let validatedMembers = [];
    try {
      validatedMembers = await Promise.all(memberValidationPromises);
    } catch (validationError) {
      return res.status(400).json({
        message: "Invalid member ID",
        error: validationError.message,
      });
    } // Create group data with creator as first admin member and additional members
    const creatorUser = await testingServices.findUserById(userId);
    const groupData = {
      name,
      description: description || "",
      creator: userId,
      members: [
        {
          userId: userId,
          username:
            creatorUser?.username ||
            creatorUser?.name ||
            creatorUser?.email?.split("@")[0] ||
            "Admin",
          role: "admin",
          addedBy: userId,
        },
        ...validatedMembers.map((member) => ({
          userId: member.userId,
          username: member.username,
          role: member.role,
          addedBy: member.addedBy,
        })),
      ],
    };

    const newGroup = await groupService.createGroup(groupData);

    // Get the io instance from app to broadcast new group created
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupCreated", {
        groupId: newGroup._id,
        name: newGroup.name,
        creator: userId,
        membersCount: newGroup.members.length,
      }); // Notify each added member about being added to the group
      for (const member of validatedMembers) {
        io.emit("groupMemberAdded", {
          groupId: newGroup._id,
          groupName: newGroup.name,
          userId: member.userId,
          username: member.username,
          addedBy: {
            id: userId,
            username:
              req.user?.username ||
              req.user?.name ||
              req.user?.email?.split("@")[0] ||
              "Admin",
          },
        });
      }
    }
    res.status(201).json({
      message: "Group created successfully",
      group: newGroup,
      addedMembers: validatedMembers.map((member) => ({
        userId: member.userId,
        username: member.username,
        role: member.role,
      })),
      totalMembers: newGroup.members.length,
    });
  } catch (error) {
    console.error("Error creating group:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get all groups for the current user
export const getUserGroups = async (req, res) => {
  try {
    const userId = req.user.id;
    const groups = await groupService.getUserGroups(userId);

    res.status(200).json({ groups });
  } catch (error) {
    console.error("Error getting user groups:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get a specific group by ID
export const getGroupById = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    const group = await groupService.getGroupById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    // Check if user is a member of this group
    if (!group.isMember(userId)) {
      return res
        .status(403)
        .json({ message: "You are not a member of this group" });
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error("Error getting group:", error);
    res.status(500).json({ message: error.message });
  }
};

// Add a member to the group
export const addGroupMember = async (req, res) => {
  try {
    const { groupId, userId } = req.body;
    const adminId = req.user.id;

    // Validate input
    const { error } = addGroupMemberValidation(req.body);
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    // Check if admin has rights
    const group = await groupService.getGroupById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    } // Check if user is an admin of the group
    if (!group.isAdmin(adminId)) {
      return res
        .status(403)
        .json({ message: "Only group admins can add members" });
    }

    // No need to check minimum members when adding a new member
    // Find the new member's information
    const userToAdd = await testingServices.findUserById(userId);
    if (!userToAdd) {
      return res.status(404).json({ message: "User to add not found" });
    } // Add the member
    const memberData = {
      userId,
      username:
        userToAdd?.username ||
        userToAdd?.name ||
        userToAdd?.email?.split("@")[0] ||
        "User",
      role: "member",
      addedBy: adminId,
    };

    const updatedGroup = await groupService.addGroupMember(groupId, memberData); // Get the io instance from app to broadcast member added
    const io = req.app.locals.io;
    if (io) {
      // Get admin information for the notification
      const adminUser = await testingServices.findUserById(adminId);
      io.emit("groupMemberAdded", {
        groupId,
        groupName: updatedGroup.name,
        userId,
        username:
          userToAdd?.username ||
          userToAdd?.name ||
          userToAdd?.email?.split("@")[0] ||
          "User",
        addedBy: {
          id: adminId,
          username:
            adminUser?.username ||
            adminUser?.name ||
            adminUser?.email?.split("@")[0] ||
            "Admin",
        },
      });
    }

    res.status(200).json({
      message: "Member added successfully",
      group: updatedGroup,
    });
  } catch (error) {
    console.error("Error adding group member:", error);
    res.status(500).json({ message: error.message });
  }
};

// Remove a member from the group
export const removeGroupMember = async (req, res) => {
  try {
    const { groupId, userId } = req.body;
    const adminId = req.user.id; // From auth middleware
    console.log(groupId, userId, adminId);

    // Validate input
    const { error } = removeGroupMemberValidation(req.body);
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    const updatedGroup = await groupService.removeGroupMember(
      groupId,
      userId,
      adminId
    );

    // If removal was successful and group has less than 3 members, archive/deactivate the group
    if (updatedGroup.members.length < 3) {
      updatedGroup.isActive = false;
      await updatedGroup.save();
    }

    // Get the io instance from app to broadcast member removed
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupMemberRemoved", {
        groupId,
        userId,
        removedBy: adminId,
        groupActive: updatedGroup.isActive,
      });
    }

    res.status(200).json({
      message: "Member removed successfully",
      group: updatedGroup,
      groupActive: updatedGroup.isActive,
    });
  } catch (error) {
    console.error("Error removing group member:", error);
    res.status(500).json({ message: error.message });
  }
};

// Update a member's role (promote to admin or demote to member)
export const updateMemberRole = async (req, res) => {
  try {
    const { groupId, userId, role } = req.body;
    const adminId = req.user.id;

    // Validate role
    if (!["admin", "member"].includes(role)) {
      return res.status(400).json({ message: "Invalid role specified" });
    }

    const updatedGroup = await groupService.updateMemberRole(
      groupId,
      userId,
      role,
      adminId
    );

    // Get the io instance from app to broadcast role updated
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupMemberRoleUpdated", {
        groupId,
        userId,
        newRole: role,
        updatedBy: adminId,
      });
    }

    res.status(200).json({
      message: `Member role updated to ${role}`,
      group: updatedGroup,
    });
  } catch (error) {
    console.error("Error updating member role:", error);
    res.status(500).json({ message: error.message });
  }
};

// Get messages for a group
export const getGroupMessages = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;
    const { limit = 50, skip = 0 } = req.query;

    // Check if user is a member of this group
    const group = await groupService.getGroupById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    if (!group.isMember(userId)) {
      return res
        .status(403)
        .json({ message: "You are not a member of this group" });
    }

    const messages = await groupService.getGroupMessages(
      groupId,
      parseInt(limit),
      parseInt(skip)
    );

    res.status(200).json({ messages });
  } catch (error) {
    console.error("Error getting group messages:", error);
    res.status(500).json({ message: error.message });
  }
};

// Send a message to a group
export const sendGroupMessage = async (req, res) => {
  try {
    const { groupId, text } = req.body;
    const userId = req.user.id;

    // Validate input
    const { error } = sendGroupMessageValidation(req.body);
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    // Check if the group exists and user is a member
    const group = await groupService.getGroupById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    if (!group.isMember(userId)) {
      return res
        .status(403)
        .json({ message: "You are not a member of this group" });
    } // Get sender information first
    const sender = await testingServices.findUserById(userId);
    const senderName =
      sender?.username ||
      sender?.name ||
      sender?.email?.split("@")[0] ||
      "User";

    // Create and save the message
    const messageData = {
      groupId,
      senderId: userId,
      senderName,
      text,
    };

    const newMessage = await groupService.sendGroupMessage(messageData);

    // Get the io instance from app to broadcast new message
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupMessageReceived", {
        groupId,
        message: {
          _id: newMessage._id,
          text: newMessage.text,
          senderId: userId,
          senderName,
          createdAt: newMessage.createdAt,
        },
      });
    }

    res.status(201).json({
      message: "Message sent successfully",
      groupMessage: newMessage,
    });
  } catch (error) {
    console.error("Error sending group message:", error);
    res.status(500).json({ message: error.message });
  }
};

// Leave group (user leaves themselves)
export const leaveGroup = async (req, res) => {
  try {
    const { groupId } = req.body;
    const userId = req.user.id;

    // Validate input
    const { error } = leaveGroupValidation({ groupId });
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    const updatedGroup = await groupService.leaveGroup(groupId, userId);

    // Get the io instance from app to broadcast member left
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupMemberLeft", {
        groupId,
        userId,
        leftAt: new Date(),
      });
    }

    res.status(200).json({
      message: "Left group successfully",
      group: updatedGroup,
    });
  } catch (error) {
    console.error("Error leaving group:", error);
    res.status(500).json({ message: error.message });
  }
};

// Delete group (only creator, group admins, or system admins can delete)
export const deleteGroup = async (req, res) => {
  try {
    const { groupId } = req.body;
    const userId = req.user.id;

    // Validate input
    const { error } = deleteGroupValidation({ groupId });
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    const result = await groupService.deleteGroup(groupId, userId);

    // Get the io instance from app to broadcast group deleted
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupDeleted", {
        groupId,
        deletedBy: userId,
        deletedAt: new Date(),
      });
    }

    res.status(200).json({
      message: result.message,
    });
  } catch (error) {
    console.error("Error deleting group:", error);
    res.status(500).json({ message: error.message });
  }
};

// Rename group
export const renameGroup = async (req, res) => {
  try {
    const { groupId, name } = req.body;
    const userId = req.user.id; // From auth middleware

    console.log("Rename group controller debug:");
    console.log("Request body:", req.body);
    console.log("User from auth:", { id: userId, user: req.user });

    // Validate input
    const { error } = renameGroupValidation({ groupId, name });
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    // Rename the group
    const updatedGroup = await groupService.renameGroup(groupId, name, userId);

    // Get the io instance from app to broadcast group renamed
    const io = req.app.locals.io;
    if (io) {
      io.emit("groupRenamed", {
        groupId,
        oldName: updatedGroup.name, // This would be the old name if we tracked it
        newName: name,
        renamedBy: userId,
        renamedAt: new Date(),
      });
    }

    res.status(200).json({
      message: "Group renamed successfully",
      group: updatedGroup,
    });
  } catch (error) {
    console.error("Error renaming group:", error);
    res.status(500).json({ message: error.message });
  }
};

// Transfer group ownership
export const transferOwnership = async (req, res) => {
  try {
    const { groupId, newOwnerId } = req.body;
    const currentOwnerId = req.user.id; // From auth middleware

    // Validate input
    const { error } = transferOwnershipValidation({ groupId, newOwnerId });
    if (error) {
      return res.status(400).json({
        message: "Validation failed",
        error: error.details[0].message,
      });
    }

    // Check if trying to transfer to self
    if (currentOwnerId === newOwnerId) {
      return res.status(400).json({
        message: "Cannot transfer ownership to yourself",
      });
    }

    // Transfer ownership
    const updatedGroup = await groupService.transferOwnership(
      groupId,
      currentOwnerId,
      newOwnerId
    );

    res.status(200).json({
      message: "Group ownership transferred successfully",
      group: {
        id: updatedGroup._id,
        name: updatedGroup.name,
        description: updatedGroup.description,
        creator: updatedGroup.creator,
        members: updatedGroup.members,
        createdAt: updatedGroup.createdAt,
        updatedAt: updatedGroup.updatedAt,
      },
    });
  } catch (error) {
    console.error("Transfer ownership error:", error);
    res.status(500).json({
      message: error.message || "Error transferring group ownership",
    });
  }
};

export default {
  createGroup,
  getUserGroups,
  getGroupById,
  addGroupMember,
  removeGroupMember,
  updateMemberRole,
  getGroupMessages,
  sendGroupMessage,
  leaveGroup,
  deleteGroup,
  renameGroup,
  transferOwnership,
};
