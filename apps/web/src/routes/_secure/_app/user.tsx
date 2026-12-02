import { createFileRoute } from "@tanstack/react-router";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@verifind/ui/components/avatar";
import { getInitials } from "@verifind/ui/lib/utils";
import { Mail, ShieldCheck } from "lucide-react";
import { ProfileEdit } from "@/components/user/profile-edit";

export const Route = createFileRoute("/_secure/_app/user")({
	component: RouteComponent,
});

function RouteComponent() {
	const { session } = Route.useRouteContext();
	return (
		<main className="grid gap-4 px-4 py-6 sm:px-6 lg:px-8">
			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<Avatar className="size-24">
						<AvatarImage src={session.data?.user.image ?? ""} />
						<AvatarFallback>
							{getInitials(session.data?.user.name ?? "")}
						</AvatarFallback>
					</Avatar>
					<div className="flex flex-col items-start">
						<h1 className="font-semibold text-md">{session.data?.user.name}</h1>
						{session.data?.user.emailVerified ? (
							<p className="flex items-center gap-1 text-primary text-sm">
								Verified account <ShieldCheck className="size-4" />
							</p>
						) : null}
						<p className="flex items-center gap-1 text-base text-muted-foreground">
							<Mail className="size-4" /> {session.data?.user.email}
						</p>
					</div>
				</div>
				<ProfileEdit />
			</div>
		</main>
	);
}
