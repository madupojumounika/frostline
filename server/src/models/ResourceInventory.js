import mongoose from 'mongoose';

const resourceInventorySchema = new mongoose.Schema(
  {
    centerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceCenter',
      required: true,
      unique: true,
      index: true,
    },
    bedsTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    bedsAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    bedsReserved: {
      type: Number,
      default: 0,
      min: 0,
    },
    blanketsAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    blanketsReserved: {
      type: Number,
      default: 0,
      min: 0,
    },
    clothingAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    clothingReserved: {
      type: Number,
      default: 0,
      min: 0,
    },
    foodPacksAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    foodPacksReserved: {
      type: Number,
      default: 0,
      min: 0,
    },
    waterUnitsAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    heatingUnitsAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    medicalKitsAvailable: {
      type: Number,
      default: 0,
      min: 0,
    },
    lowStockThreshold: {
      type: Number,
      default: 10,
      min: 0,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

resourceInventorySchema.virtual('isLowStock').get(function isLowStock() {
  return (
    (this.bedsTotal > 0 && this.bedsAvailable <= Math.max(3, Math.floor(this.bedsTotal * 0.15))) ||
    this.blanketsAvailable <= this.lowStockThreshold ||
    this.foodPacksAvailable <= this.lowStockThreshold
  );
});

resourceInventorySchema.set('toJSON', { virtuals: true });
resourceInventorySchema.set('toObject', { virtuals: true });

export const ResourceInventory = mongoose.model('ResourceInventory', resourceInventorySchema);
