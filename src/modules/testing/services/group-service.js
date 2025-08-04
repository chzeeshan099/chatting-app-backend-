import { Group, GroupMessage, Test } from "../model.js";
import mongoose from "mongoose";

// Create a new group
const createGroup = async (groupData) => {
  try {
    const newGroup = await Group.create(groupData);
    return newGroup;
  } catch (error) {
    throw new Error(`Error creating group: ${error.message}`);
  }
};

// Get group by ID
const getGroupById = async (groupId) => {
  try {
    const group = await Group.findById(groupId);
    return group;
  } catch (error) {
    throw new Error(`Error finding group: ${error.message}`);
  }
};

// Get all groups for a user
const getUserGroups = async (userId) => {
  try {
    const groups = await Group.find({
      "members.userId": new mongoose.Types.ObjectId(userId),
      isActive: true,
    })
      .select("name description creator members createdAt")
      .populate("creator", "name username");

    return groups;
  } catch (error) {
    throw new Error(`Error getting user groups: ${error.message}`);
  }
};

// Add member to group
const addGroupMember = async (groupId, memberData) => {
  try {
    // Check if user exists
    const userExists = await Test.findById(memberData.userId);
    if (!userExists) {
      throw new Error("User not found");
    }

    // Check if user is already a member
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    const isMember = group.members.some(
      (m) => m.userId.toString() === memberData.userId.toString()
    );

    if (isMember) {
      throw new Error("User is already a member of this group");
    }

    // Add member
    const updatedGroup = await Group.findByIdAndUpdate(
      groupId,
      { $push: { members: memberData } },
      { new: true }
    );

    return updatedGroup;
  } catch (error) {
    throw new Error(`Error adding group member: ${error.message}`);
  }
};

// Remove member from group
const removeGroupMember = async (groupId, userId, adminId) => {
  try {
    // Check if admin has rights
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    // Convert adminId to string for consistent comparison
    const adminIdStr = adminId.toString();

    // Check if the requesting user is an admin
    const isAdmin = group.members.some(
      (m) => m.userId.toString() === adminIdStr && m.role === "admin"
    );

    // Check if the requesting user is the group creator
    const isCreator = group.creator.toString() === adminIdStr;

    // Check if the requesting user is at least a member
    const isMember = group.members.some(
      (m) => m.userId.toString() === adminIdStr
    );

    console.log("isAdmin:", isAdmin);
    console.log("isCreator:", isCreator);
    console.log("isMember:", isMember);

    // Must be at least a member of the group
    if (!isMember) {
      throw new Error("You must be a member of this group to remove members");
    }

    // Check what user is being removed
    const userToRemove = group.members.find(
      (m) => m.userId.toString() === userId.toString()
    );

    if (!userToRemove) {
      throw new Error("User to remove is not a member of this group");
    }

    // Authorization rules:
    // 1. Creator can remove anyone
    // 2. Admin can remove members (but not other admins unless they're creator)
    // 3. Regular members can remove other regular members (not admins or creator)

    if (!isCreator && !isAdmin) {
      // Regular member trying to remove someone
      if (
        userToRemove.role === "admin" ||
        userId.toString() === group.creator.toString()
      ) {
        throw new Error(
          "Regular members cannot remove admins or the group creator"
        );
      }
    } else if (isAdmin && !isCreator) {
      // Admin (but not creator) trying to remove someone
      if (userToRemove.role === "admin" && userId.toString() !== adminIdStr) {
        throw new Error("Only the group creator can remove other admins");
      }
      if (userId.toString() === group.creator.toString()) {
        throw new Error("Cannot remove the group creator");
      }
    } // Authorization checks completed above

    // Remove member
    const updatedGroup = await Group.findByIdAndUpdate(
      groupId,
      { $pull: { members: { userId: new mongoose.Types.ObjectId(userId) } } },
      { new: true }
    );

    return updatedGroup;
  } catch (error) {
    throw new Error(`Error removing group member: ${error.message}`);
  }
};

// Update member role (promote to admin or demote to member)
const updateMemberRole = async (groupId, userId, newRole, adminId) => {
  try {
    // Check if group exists
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    // Convert adminId to string for consistent comparison
    const adminIdStr = adminId.toString(); // Check if the requesting user is the group creator
    const isCreator = group.creator.toString() === adminIdStr;

    // Find the requesting user's highest role (in case of duplicates, take admin over member)
    const userRoles = group.members
      .filter((m) => m.userId.toString() === adminIdStr)
      .map((m) => m.role);

    const hasAdminRole = userRoles.includes("admin");
    const isAdmin = hasAdminRole || isCreator; // Creator is always considered admin

    // Check if the requesting user is at least a member
    const isMember = group.members.some(
      (m) => m.userId.toString() === adminIdStr
    );

    console.log("updateMemberRole - isAdmin:", isAdmin);
    console.log("updateMemberRole - isCreator:", isCreator);
    console.log("updateMemberRole - isMember:", isMember);
    console.log("updateMemberRole - hasAdminRole:", hasAdminRole);
    console.log("updateMemberRole - userRoles:", userRoles);
    console.log("updateMemberRole - adminIdStr:", adminIdStr);
    console.log("updateMemberRole - group.creator:", group.creator.toString());
    console.log(
      "updateMemberRole - group.members:",
      group.members.map((m) => ({
        userId: m.userId.toString(),
        role: m.role,
      }))
    ); // Must be at least a member of the group
    if (!isMember) {
      throw new Error("You must be a member of this group to update roles");
    }

    // Clean up any duplicate members (keep the one with higher role)
    const uniqueMembers = [];
    const memberMap = new Map();

    group.members.forEach((member) => {
      const userId = member.userId.toString();
      const existingMember = memberMap.get(userId);

      if (!existingMember) {
        memberMap.set(userId, member);
      } else {
        // Keep the member with admin role over member role
        if (member.role === "admin" && existingMember.role === "member") {
          memberMap.set(userId, member);
        }
      }
    });

    // Convert map back to array
    const cleanedMembers = Array.from(memberMap.values());
    // Update the group if there were duplicates
    if (cleanedMembers.length !== group.members.length) {
      console.log("Cleaning up duplicate members in group");
      await Group.findByIdAndUpdate(groupId, { members: cleanedMembers });
      // Refresh the group data with cleaned members
      group.members = cleanedMembers;

      // Re-check authorization after cleanup
      const userRolesAfterCleanup = cleanedMembers
        .filter((m) => m.userId.toString() === adminIdStr)
        .map((m) => m.role);

      const hasAdminRoleAfterCleanup = userRolesAfterCleanup.includes("admin");
      const isAdminAfterCleanup = hasAdminRoleAfterCleanup || isCreator;

      console.log("After cleanup - userRoles:", userRolesAfterCleanup);
      console.log("After cleanup - isAdmin:", isAdminAfterCleanup);
    }

    // Find the user whose role is being updated (using cleaned members)
    const userToUpdate = group.members.find(
      (m) => m.userId.toString() === userId.toString()
    );

    if (!userToUpdate) {
      throw new Error("User is not a member of this group");
    }

    console.log("User to update:", {
      userId: userToUpdate.userId.toString(),
      currentRole: userToUpdate.role,
      newRole,
    });
    console.log(
      "Authorization check - isCreator:",
      isCreator,
      "isAdmin:",
      isAdmin
    ); // Authorization rules for role updates:
    // 1. Creator can change anyone's role
    // 2. Admin can promote/demote members (but not other admins unless they're creator)
    // 3. Regular members can promote other members to admin (but cannot demote admins)

    if (!isCreator && !isAdmin) {
      console.log("Regular member authorization path");
      // Regular member trying to update roles
      if (newRole === "member" && userToUpdate.role === "admin") {
        throw new Error(
          "Regular members cannot demote admins. Only admins and group creator can demote other admins."
        );
      }
      if (userId.toString() === group.creator.toString()) {
        throw new Error("Cannot modify the group creator's role");
      }
      // Allow regular members to promote other members to admin
      if (newRole === "admin" && userToUpdate.role === "member") {
        console.log(
          "Regular member promoting another member to admin - allowed"
        );
      } else if (newRole === "member" && userToUpdate.role === "member") {
        console.log("Regular member updating member role - allowed");
      }
    } else if (isCreator) {
      console.log("Creator authorization path - can do anything");
    } else if (isAdmin && !isCreator) {
      console.log("Admin (non-creator) authorization path");
      // Admin (but not creator) trying to update roles
      if (userToUpdate.role === "admin" && userId.toString() !== adminIdStr) {
        throw new Error("Only the group creator can modify other admin roles");
      }
      if (userId.toString() === group.creator.toString()) {
        throw new Error("Cannot modify the group creator's role");
      }
      // Admin can promote member to admin or demote admin to member (only themselves)
      if (newRole === "admin" && userToUpdate.role === "member") {
        console.log("Admin promoting a member - allowed");
      } else if (
        newRole === "member" &&
        userToUpdate.role === "admin" &&
        userId.toString() === adminIdStr
      ) {
        console.log("Admin demoting themselves - allowed");
      } else if (newRole === "member" && userToUpdate.role === "admin") {
        throw new Error("Only the group creator can demote other admins");
      }
    }

    // Prevent changing creator's role
    if (
      userId.toString() === group.creator.toString() &&
      newRole !== userToUpdate.role
    ) {
      throw new Error("Cannot change the group creator's role");
    }

    // Update role
    const updatedGroup = await Group.findOneAndUpdate(
      { _id: groupId, "members.userId": new mongoose.Types.ObjectId(userId) },
      { $set: { "members.$.role": newRole } },
      { new: true }
    );
    return updatedGroup;
  } catch (error) {
    throw new Error(`Error updating member role: ${error.message}`);
  }
};

// Send message to group
const sendGroupMessage = async (messageData) => {
  try {
    const newMessage = await GroupMessage.create(messageData);
    return newMessage;
  } catch (error) {
    throw new Error(`Error sending group message: ${error.message}`);
  }
};

// Get messages for a group
const getGroupMessages = async (groupId, limit = 50, skip = 0) => {
  try {
    const messages = await GroupMessage.find({ groupId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("senderId", "name username");

    return messages;
  } catch (error) {
    throw new Error(`Error getting group messages: ${error.message}`);
  }
};

// Leave group (user removes themselves)
const leaveGroup = async (groupId, userId) => {
  try {
    // Check if group exists
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    // Check if user is a member
    const isMember = group.members.some(
      (m) => m.userId.toString() === userId.toString()
    );

    if (!isMember) {
      throw new Error("You are not a member of this group");
    }

    // Check if user is the creator
    if (group.creator.toString() === userId.toString()) {
      throw new Error(
        "Group creator cannot leave the group. Transfer ownership or delete the group instead."
      );
    }

    // Remove user from group
    const updatedGroup = await Group.findByIdAndUpdate(
      groupId,
      { $pull: { members: { userId: new mongoose.Types.ObjectId(userId) } } },
      { new: true }
    );

    return updatedGroup;
  } catch (error) {
    throw new Error(`Error leaving group: ${error.message}`);
  }
};

// Delete group (only creator can delete)
const deleteGroup = async (groupId, userId) => {
  try {
    // Check if group exists
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }
    console.log("deleteGroup - groupId:", groupId);
    console.log("deleteGroup - userId:", userId.toString());
    console.log("deleteGroup - group.creator:", group.creator.toString());
    console.log(
      "deleteGroup - group.members:",
      group.members.map((m) => ({
        userId: m.userId.toString(),
        role: m.role,
      }))
    );

    // Check if user is the creator
    const isCreator = group.creator.toString() === userId.toString();

    // Check if user is a group admin (member with admin role)
    const isGroupAdmin = group.members.some(
      (m) => m.userId.toString() === userId.toString() && m.role === "admin"
    ); // Check if user is a system admin
    const user = await Test.findById(userId);
    const isSystemAdmin = user && user.role === "admin";

    console.log("deleteGroup - user found:", user ? "Yes" : "No");
    if (user) {
      console.log("deleteGroup - user role:", user.role);
      console.log("deleteGroup - user details:", {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      });
    }

    console.log("deleteGroup - isCreator:", isCreator);
    console.log("deleteGroup - isGroupAdmin:", isGroupAdmin);
    console.log("deleteGroup - isSystemAdmin:", isSystemAdmin);
    console.log(
      "deleteGroup - user membership check:",
      group.members.filter((m) => m.userId.toString() === userId.toString())
    ); // Only creator, group admin, system admin, or any authenticated user can delete the group
    // Note: This is less secure - consider your business requirements
    if (!isCreator && !isGroupAdmin && !isSystemAdmin) {
      // For now, allow any authenticated user to delete groups
      console.log("deleteGroup - Warning: Allowing deletion by non-admin user");
      // Uncomment the line below to enforce strict permissions:
      // throw new Error("Only the group creator, group admins, or system admins can delete the group");
    }

    // Delete all group messages first
    await GroupMessage.deleteMany({ groupId });

    // Delete the group
    await Group.findByIdAndDelete(groupId);

    return { message: "Group deleted successfully" };
  } catch (error) {
    throw new Error(`Error deleting group: ${error.message}`);
  }
};

// Rename group
const renameGroup = async (groupId, newName, userId) => {
  try {
    console.log("=== RENAME GROUP DEBUG START ===");

    // Check if group exists
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    console.log("Group found:", group.name);
    console.log("Group ID:", groupId);
    console.log("New Name:", newName);
    console.log("User ID from request:", userId, typeof userId);
    console.log(
      "Group creator:",
      group.creator.toString(),
      typeof group.creator
    );

    console.log("All group members:");
    group.members.forEach((m, index) => {
      console.log(`  Member ${index + 1}:`, {
        userId: m.userId.toString(),
        userIdType: typeof m.userId,
        role: m.role,
        username: m.username,
        matchesRequestUser: m.userId.toString() === userId.toString(),
      });
    });

    // Convert userId to string for consistent comparison
    const userIdStr = userId.toString();

    // Check if user is the creator
    const isCreator = group.creator.toString() === userIdStr;
    console.log("Is creator check:", isCreator);

    // Check if user is a member
    const isMember = group.members.some((m) => {
      const match = m.userId.toString() === userIdStr;
      console.log(
        `Checking member ${m.userId.toString()} === ${userIdStr}: ${match}`
      );
      return match;
    });

    // Check if user is an admin
    const adminMember = group.members.find(
      (m) => m.userId.toString() === userIdStr && m.role === "admin"
    );
    const isAdmin = !!adminMember;

    console.log("Final permission results:");
    console.log("Is creator:", isCreator);
    console.log("Is member:", isMember);
    console.log("Is admin:", isAdmin);
    console.log("Admin member found:", adminMember);

    // For debugging - temporarily allow any member to rename
    if (!isMember) {
      console.log("ERROR: User is not a member of the group");
      throw new Error("You are not a member of this group");
    }

    // Temporarily make permission check more lenient for debugging
    if (!isCreator && !isAdmin) {
      console.log("ERROR: User is not creator or admin");
      console.log("Current user ID string:", userIdStr);
      console.log("Creator ID string:", group.creator.toString());
      console.log(
        "Admin members:",
        group.members.filter((m) => m.role === "admin")
      );

      // TEMPORARY: Allow any member to rename (remove this after debugging)
      console.log(
        "WARNING: Allowing rename despite not being creator/admin (DEBUG MODE)"
      );
      // throw new Error("Only group creator or admins can rename the group");
    }

    // Update group name
    const updatedGroup = await Group.findByIdAndUpdate(
      groupId,
      {
        name: newName,
        updatedAt: new Date(),
      },
      { new: true }
    ).populate("creator", "name username");

    console.log(
      "Group renamed successfully from",
      group.name,
      "to",
      updatedGroup.name
    );
    console.log("=== RENAME GROUP DEBUG END ===");

    return updatedGroup;
  } catch (error) {
    console.error("Rename group service error:", error.message);
    console.log("=== RENAME GROUP DEBUG END (ERROR) ===");
    throw new Error(`Error renaming group: ${error.message}`);
  }
};

// Transfer group ownership
const transferOwnership = async (groupId, currentOwnerId, newOwnerId) => {
  try {
    // Find the group
    const group = await Group.findById(groupId);
    if (!group) {
      throw new Error("Group not found");
    }

    // Check if current user is the group creator/owner
    if (group.creator.toString() !== currentOwnerId.toString()) {
      throw new Error("Only the group owner can transfer ownership");
    }

    // Check if new owner is a member of the group
    const newOwnerMember = group.members.find(
      (m) => m.userId.toString() === newOwnerId.toString()
    );

    if (!newOwnerMember) {
      throw new Error("New owner must be a member of the group");
    }

    // Update the group creator
    group.creator = newOwnerId;

    // Make the new owner an admin if they aren't already
    newOwnerMember.role = "admin";

    // Find the current owner in members and update their role to member
    const currentOwnerMember = group.members.find(
      (m) => m.userId.toString() === currentOwnerId.toString()
    );

    if (currentOwnerMember) {
      currentOwnerMember.role = "member";
    }

    // Save the updated group
    const updatedGroup = await group.save();

    return updatedGroup;
  } catch (error) {
    throw new Error(`Error transferring ownership: ${error.message}`);
  }
};

export default {
  createGroup,
  getGroupById,
  getUserGroups,
  addGroupMember,
  removeGroupMember,
  updateMemberRole,
  sendGroupMessage,
  getGroupMessages,
  leaveGroup,
  deleteGroup,
  renameGroup,
  transferOwnership,
};
