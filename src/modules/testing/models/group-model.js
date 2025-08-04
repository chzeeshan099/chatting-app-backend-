import mongoose from "mongoose";
const { Schema } = mongoose;

// Group member schema with role (admin or member)
const groupMemberSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: "Test", // Referencing the Test model for users
    required: true,
  },
  username: {
    type: String,
    default: "Unknown", // Default username if not provided
  },
  role: {
    type: String,
    enum: ["admin", "member"],
    default: "member",
  },
  addedBy: {
    type: Schema.Types.ObjectId,
    ref: "Test", // Who added this member
    required: true,
  },
  joinedAt: {
    type: Date,
    default: Date.now,
  },
});

// Group schema
const groupSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    creator: {
      type: Schema.Types.ObjectId,
      ref: "Test", // Referencing the Test model for users
      required: true,
    },
    members: [groupMemberSchema],
    isActive: {
      type: Boolean,
      default: true,
    },
    image: {
      type: String,
      default: null, // Optional group image/avatar
    },
  },
  {
    timestamps: true,
  }
);

// Add virtual property to get total member count
groupSchema.virtual("memberCount").get(function () {
  return this.members.length;
});

// Method to check if user is admin
groupSchema.methods.isAdmin = function (userId) {
  const member = this.members.find(
    (m) => m.userId.toString() === userId.toString() && m.role === "admin"
  );
  return !!member;
};

// Method to check if user is member of the group
groupSchema.methods.isMember = function (userId) {
  return this.members.some((m) => m.userId.toString() === userId.toString());
};

const Group = mongoose.model("Group", groupSchema);

export default Group;
