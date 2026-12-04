import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IModelCodingElo extends Omit<Document, "model"> {
      model: string;
      rating: number;
      peakRating: number;
      matchesPlayed: number;
      wins: number;
      losses: number;
      draws: number;
      lastRunId?: string;
      lastScenarioId?: string;
      createdAt: Date;
      updatedAt: Date;
}

const ModelCodingEloSchema = new Schema<IModelCodingElo>(
      {
            model: {
                  type: String,
                  required: true,
                  unique: true,
                  trim: true,
                  index: true,
            },
            rating: {
                  type: Number,
                  required: true,
                  default: 1200,
            },
            peakRating: {
                  type: Number,
                  required: true,
                  default: 1200,
            },
            matchesPlayed: {
                  type: Number,
                  required: true,
                  default: 0,
            },
            wins: {
                  type: Number,
                  required: true,
                  default: 0,
            },
            losses: {
                  type: Number,
                  required: true,
                  default: 0,
            },
            draws: {
                  type: Number,
                  required: true,
                  default: 0,
            },
            lastRunId: {
                  type: String,
                  trim: true,
            },
            lastScenarioId: {
                  type: String,
                  trim: true,
            },
      },
      {
            timestamps: true,
      }
);

ModelCodingEloSchema.index({ rating: -1, matchesPlayed: -1 });

export const ModelCodingElo: Model<IModelCodingElo> =
      (mongoose.models.ModelCodingElo as Model<IModelCodingElo>) ||
      mongoose.model<IModelCodingElo>("ModelCodingElo", ModelCodingEloSchema);