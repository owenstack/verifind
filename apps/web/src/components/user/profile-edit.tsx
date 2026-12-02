// biome-ignore-all lint/performance/noJsxPropsBind: filter chips bind inline setters

import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import {
	Avatar,
	AvatarBadge,
	AvatarFallback,
	AvatarImage,
} from "@verifind/ui/components/avatar";
import { Button } from "@verifind/ui/components/button";
import {
	Drawer,
	DrawerContent,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@verifind/ui/components/drawer";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
} from "@verifind/ui/components/field";
import { Spinner } from "@verifind/ui/components/spinner";
import { toast } from "@verifind/ui/components/toast";
import {
	type FileWithPreview,
	formatBytes,
	useFileUpload,
} from "@verifind/ui/hooks/use-file-upload";
import { getInitials } from "@verifind/ui/lib/utils";
import { Camera, Edit, X } from "lucide-react";
import { useCallback, useState } from "react";
import z from "zod";
import { updateUser, useSession } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

const profileSchema = z.object({
	name: z.string().min(1, "Name is required"),
	email: z.email("Invalid email address"),
	phone: z.e164().optional(),
	image: z.url("Invalid image URL").optional(),
});

const maxSize = 5 * 1024 * 1024; // 5MB
const LEADING_SLASH = /^\//;

/** Our object keys are the URL path after the asset bucket's origin. */
function getObjectKey(url: string): string | null {
	try {
		const { pathname } = new URL(url);
		const key = decodeURIComponent(pathname.replace(LEADING_SLASH, ""));
		return key.startsWith("uploads/") ? key : null;
	} catch {
		return null;
	}
}

function getErrorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "Please try again.";
}

export function ProfileEdit() {
	const [open, setOpen] = useState(false);
	const [uploadError, setUploadError] = useState<string | null>(null);
	const { data } = useSession();
	const { user } = data ?? {};

	const form = useForm({
		defaultValues: {
			name: user?.name,
			email: user?.email,
			phone: "",
			image: user?.image,
		} as z.input<typeof profileSchema>,
		validators: {
			onSubmit: profileSchema,
		},
		onSubmit: ({ value }) => {
			toast.promise(updateUser(value), {
				loading: "Updating profile...",
				success: (res) => {
					if (res.error) {
						return {
							title: "Failed to update profile",
							description: res.error.message,
							type: "error" as const,
						};
					}
					return "Profile updated successfully";
				},
				error: "Failed to update profile",
			});
		},
	});

	const { mutateAsync: uploadFile, isPending: isUploading } = useMutation(
		orpc.miscellaneous.files.put.mutationOptions()
	);
	const { mutateAsync: deleteFile, isPending: isDeleting } = useMutation(
		orpc.miscellaneous.files.delete.mutationOptions()
	);
	const isBusy = isUploading || isDeleting;

	const deleteFromBucket = useCallback(
		async (url: string | undefined) => {
			const key = url ? getObjectKey(url) : null;
			if (!key) {
				return;
			}
			await deleteFile({ key });
		},
		[deleteFile]
	);

	const handleFilesAdded = useCallback(
		(addedFiles: FileWithPreview[]) => {
			const [added] = addedFiles;
			const file = added?.file;
			if (!(file instanceof File)) {
				return;
			}
			const previousUrl = form.getFieldValue("image");
			setUploadError(null);
			toast.promise(
				(async () => {
					const result = await uploadFile({ file, folder: "profile" });
					form.setFieldValue("image", result.url);
					// Remove the replaced avatar from the bucket so it isn't orphaned.
					await deleteFromBucket(previousUrl);
					return result;
				})(),
				{
					loading: "Uploading avatar...",
					success: "Avatar uploaded",
					error: (error: unknown) => {
						setUploadError(getErrorMessage(error));
						return `Failed to upload avatar: ${getErrorMessage(error)}`;
					},
				}
			);
		},
		[deleteFromBucket, form, uploadFile]
	);

	const [
		{ files, isDragging, errors },
		{
			removeFile,
			clearErrors,
			handleDragEnter,
			handleDragLeave,
			handleDragOver,
			handleDrop,
			openFileDialog,
			getInputProps,
		},
	] = useFileUpload({
		maxFiles: 1,
		maxSize,
		accept: "image/*",
		multiple: false,
		onFilesAdded: handleFilesAdded,
	});

	const handleRemove = useCallback(async () => {
		const currentUrl = form.getFieldValue("image");
		setUploadError(null);
		clearErrors();
		const [currentFile] = files;
		if (currentFile) {
			removeFile(currentFile.id);
		}

		try {
			await toast.promise(deleteFromBucket(currentUrl), {
				loading: "Removing avatar...",
				success: "Avatar removed",
				error: (error: unknown) =>
					`Failed to remove avatar: ${getErrorMessage(error)}`,
			});
			form.setFieldValue("image", undefined);
		} catch (error) {
			setUploadError(getErrorMessage(error));
		}
	}, [clearErrors, deleteFromBucket, files, form, removeFile]);

	const uploadErrors = [
		...errors.map((message) => ({ message })),
		...(uploadError ? [{ message: uploadError }] : []),
	];

	return (
		<Drawer onOpenChange={setOpen} open={open}>
			<DrawerTrigger
				render={
					<Button size="icon-lg" variant="ghost">
						<Edit />
					</Button>
				}
			/>
			<DrawerContent>
				<DrawerHeader>
					<DrawerTitle>Edit Profile</DrawerTitle>
				</DrawerHeader>
				<form
					className="p-4"
					onSubmit={(e) => {
						e.preventDefault();
						form.handleSubmit(e);
					}}
				>
					<FieldGroup>
						<form.Field name="image">
							{(field) => {
								const isInvalid =
									field.state.meta.isTouched && !field.state.meta.isValid;
								const [currentFile] = files;
								const previewUrl =
									currentFile?.preview ?? field.state.value ?? "";
								return (
									<Field className="mx-auto w-fit" data-invalid={isInvalid}>
										<div className="flex flex-col items-center gap-2">
											<div className="relative">
												<Button
													aria-label="Change profile picture"
													className={`size-34! rounded-full p-0 ${isDragging ? "ring-2 ring-primary ring-offset-2" : ""}`}
													disabled={isBusy}
													onClick={openFileDialog}
													onDragEnter={handleDragEnter}
													onDragLeave={handleDragLeave}
													onDragOver={handleDragOver}
													onDrop={handleDrop}
													render={
														<div className="flex items-center justify-center">
															<Avatar className="size-32">
																<AvatarImage src={previewUrl} />
																<AvatarFallback>
																	{getInitials(user?.name ?? "")}
																</AvatarFallback>
																<AvatarBadge className="size-8! [&>svg]:size-6!">
																	{isBusy ? <Spinner /> : <Camera />}
																</AvatarBadge>
															</Avatar>
														</div>
													}
													type="button"
													variant="ghost"
												/>
												<input
													{...getInputProps()}
													aria-label="Profile picture"
													className="sr-only"
												/>
												{previewUrl ? (
													<Button
														aria-label="Remove avatar"
														className="absolute top-1 right-1 z-10 rounded-full"
														disabled={isBusy}
														onClick={handleRemove}
														size="icon-xs"
														type="button"
														variant="outline"
													>
														<X className="size-3.5" />
													</Button>
												) : null}
												{isBusy ? (
													<div className="absolute inset-0 z-20 flex items-center justify-center rounded-full bg-background/70">
														<Spinner className="size-8" />
													</div>
												) : null}
											</div>
											<FieldDescription>
												Images up to {formatBytes(maxSize)}
											</FieldDescription>
										</div>
										<FieldError errors={field.state.meta.errors} />
										{uploadErrors.length > 0 && (
											<FieldError errors={uploadErrors} />
										)}
									</Field>
								);
							}}
						</form.Field>
					</FieldGroup>
				</form>
			</DrawerContent>
		</Drawer>
	);
}
