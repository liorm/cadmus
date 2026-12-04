import { CadmusClient } from "@cadmus/contract/client";

export type MemberCadmusClientOptions = {
	token?: string;
	accountId?: string;
	userId?: string;
};

export function createMemberCadmusClient(
	options: MemberCadmusClientOptions = {},
): CadmusClient {
	return new CadmusClient({
		baseUrl: "",
		useTickets: true,
		token: options.token,
		accountId: options.accountId,
		userId: options.userId,
	});
}

export async function probeHealth(): Promise<boolean> {
	try {
		const res = await fetch("/health", { credentials: "include" });
		return res.ok;
	} catch {
		return false;
	}
}

export async function probePrincipal(
	accessToken: string,
): Promise<unknown | null> {
	try {
		const res = await fetch("/api/auth/whoami", {
			headers: { Authorization: `Bearer ${accessToken}` },
			credentials: "include",
		});
		if (!res.ok) return null;
		return (await res.json()) as unknown;
	} catch {
		return null;
	}
}
