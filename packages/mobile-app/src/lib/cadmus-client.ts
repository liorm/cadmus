import { CadmusClient } from "@cadmus/contract/client";

export type MemberCadmusClientOptions = {
	token?: string;
	accountId?: string;
	userId?: string;
	familyId?: string;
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
		familyId: options.familyId,
	});
}
