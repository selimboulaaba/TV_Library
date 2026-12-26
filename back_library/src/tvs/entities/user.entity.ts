import mongoose, { Document } from "mongoose";

export const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    // Seed for the generated Lorelei avatar; empty means "use the username".
    avatarSeed: { type: String, required: false, default: '' },
    createdAt: { type: Date, default: Date.now },
});

export interface User extends Document {
    username: string;
    password: string;
    avatarSeed: string;
    createdAt: Date;
}
