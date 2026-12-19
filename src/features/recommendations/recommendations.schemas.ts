import { z } from "zod";

export const createRecommendationRequestSchema = z.object({
  recommenderEmail: z
    .string()
    .trim()
    .email("Please enter a valid business email address.")
    .max(160),
  recommenderName: z.string().trim().max(120).optional().default(""),
  relationship: z
    .string()
    .trim()
    .min(1, "Select or enter your professional relationship.")
    .max(80),
  position: z
    .string()
    .trim()
    .min(1, "Enter your position or context during this collaboration.")
    .max(120),
  requestMessage: z.string().trim().max(600).optional().default(""),
});

export const publicRecommendationSubmissionSchema = z.object({
  token: z.string().trim().min(16, "Invalid recommendation link.").max(200),
  recommenderName: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(120),
  recommenderPosition: z
    .string()
    .trim()
    .min(2, "Please enter your job title or role.")
    .max(120),
  rating: z
    .number()
    .int("Rating must be a whole number from 1 to 5.")
    .min(1, "Select a star rating from 1 to 5.")
    .max(5, "Rating cannot exceed 5 stars."),
  content: z
    .string()
    .trim()
    .min(20, "Please write at least 20 characters for your recommendation.")
    .max(2000, "Recommendation must be 2,000 characters or fewer."),
});

export type CreateRecommendationRequestInput = z.infer<
  typeof createRecommendationRequestSchema
>;
export type PublicRecommendationSubmissionInput = z.infer<
  typeof publicRecommendationSubmissionSchema
>;
