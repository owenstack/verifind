import { ORPCError } from "@orpc/server";
import z from "zod";

import { protectedProcedure } from "../index";

/** Maximum accepted upload size — 10 MB. */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const TRAILING_SLASH = /\/$/;
const OBJECT_KEY = /^[^\s\\]+$/;

/** Allowed MIME types mapped to the extension used for stored objects. */
const FILE_EXTENSIONS = new Map<string, string>([
	["image/jpeg", ".jpg"],
	["image/png", ".png"],
	["image/webp", ".webp"],
	["image/gif", ".gif"],
	["application/pdf", ".pdf"],
]);

const uploadInputSchema = z.object({
	file: z.instanceof(File),
	folder: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.regex(
			/^[a-zA-Z0-9_-]+$/,
			"Use only letters, numbers, dashes and underscores."
		)
		.default("default"),
});

const deleteInputSchema = z.object({
	key: z.string().min(1).max(512).regex(OBJECT_KEY, "Invalid object key."),
});

/** Namespace uploads by user and use an opaque name to avoid overwrites. */
function createObjectKey(
	folder: string,
	userId: string,
	extension: string
): string {
	return `uploads/${folder}/${userId}/${crypto.randomUUID()}${extension}`;
}

/** Only let a user delete objects stored under their own namespace. */
function isOwnedBy(key: string, userId: string): boolean {
	const parts = key.split("/");
	return (
		parts.length === 4 &&
		parts[0] === "uploads" &&
		parts[2] === userId &&
		!key.includes("..")
	);
}

export const miscellaneousRouter = {
	files: {
		put: protectedProcedure
			.input(uploadInputSchema)
			.handler(async ({ context, input }) => {
				const { storage } = context.config;
				if (!storage) {
					throw new ORPCError("PRECONDITION_FAILED", {
						message: "Object storage is not configured on this server.",
					});
				}

				const { file, folder } = input;
				if (file.size === 0) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Cannot upload an empty file.",
					});
				}
				if (file.size > MAX_FILE_SIZE) {
					throw new ORPCError("BAD_REQUEST", {
						message: `File exceeds the maximum upload size of ${
							MAX_FILE_SIZE / 1024 / 1024
						} MB.`,
					});
				}

				const extension = FILE_EXTENSIONS.get(file.type);
				if (!extension) {
					throw new ORPCError("BAD_REQUEST", {
						message: `Unsupported file type: ${file.type || "unknown"}.`,
					});
				}

				const key = createObjectKey(folder, context.session.user.id, extension);
				try {
					await storage.bucket.put(key, file, {
						httpMetadata: {
							contentType: file.type,
							cacheControl: "public, max-age=31536000, immutable",
						},
					});
				} catch (cause) {
					throw new ORPCError("INTERNAL_SERVER_ERROR", {
						message: "Failed to upload the file.",
						cause,
					});
				}

				return {
					key,
					url: `${storage.publicUrl.replace(TRAILING_SLASH, "")}/${key}`,
				};
			}),

		delete: protectedProcedure
			.input(deleteInputSchema)
			.handler(async ({ context, input }) => {
				const { storage } = context.config;
				if (!storage) {
					throw new ORPCError("PRECONDITION_FAILED", {
						message: "Object storage is not configured on this server.",
					});
				}

				if (!isOwnedBy(input.key, context.session.user.id)) {
					throw new ORPCError("FORBIDDEN", {
						message: "You cannot delete this file.",
					});
				}

				try {
					await storage.bucket.delete(input.key);
				} catch (cause) {
					throw new ORPCError("INTERNAL_SERVER_ERROR", {
						message: "Failed to delete the file.",
						cause,
					});
				}

				return { success: true };
			}),
	},
};
