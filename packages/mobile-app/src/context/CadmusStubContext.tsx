import type { CadmusClient } from "@cadmus/contract/client";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { createMemberCadmusClient, probeHealth } from "@/lib/cadmus-client";

type CadmusStubValue = {
	client: CadmusClient;
	healthStatus: string;
};

const Ctx = createContext<CadmusStubValue | null>(null);

export function CadmusStubProvider({ children }: { children: ReactNode }) {
	const client = useMemo(() => createMemberCadmusClient(), []);
	const [healthStatus, setHealthStatus] = useState("checking");

	useEffect(() => {
		let cancelled = false;
		void probeHealth().then((ok) => {
			if (!cancelled) {
				setHealthStatus(ok ? "worker ok" : "worker unreachable");
			}
		});
		return () => {
			cancelled = true;
		};
	}, []);

	const value = useMemo(
		() => ({ client, healthStatus }),
		[client, healthStatus],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCadmusStub(): CadmusStubValue {
	const ctx = useContext(Ctx);
	if (!ctx) throw new Error("useCadmusStub outside CadmusStubProvider");
	return ctx;
}
