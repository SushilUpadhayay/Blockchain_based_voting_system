const mongoose = require('mongoose');

const voterRosterSchema = new mongoose.Schema(
  {
    electionId: {
      type: Number,
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
    },
    citizenshipNumber: {
      type: String,
      required: true,
      trim: true,
    },
    dateOfBirth: {
      type: String,   // stored as YYYY-MM-DD string; validated at import time
      required: true,
      trim: true,
    },
    gender: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: false,
      trim: true,
      default: '',
    },
    invitationSent: {
      type: Boolean,
      default: false,
    },
    registeredUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    invitationToken: {
      type: String,
      default: undefined,
    },
    tokenExpiresAt: {
      type: Date,
      default: null,
    },
    tokenConsumedAt: {
      type: Date,
      default: null,
    },
    failedAttemptCount: {
      type: Number,
      default: 0,
    },
    matchResult: {
      type: String,
      enum: ['full_match', 'partial_match', 'manual_review', null],
      default: null,
    },
    matchDetails: {
      type: Object,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'blocked', null],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    walletAddress: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
  },
  { timestamps: true }
);

// Compound index to ensure an email is only imported once per election
voterRosterSchema.index({ electionId: 1, email: 1 }, { unique: true });
voterRosterSchema.index({ invitationToken: 1 }, { unique: true, sparse: true });

const VoterRoster = mongoose.model('VoterRoster', voterRosterSchema);
module.exports = VoterRoster;
