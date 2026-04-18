import { http, createConfig } from "wagmi";
import { celo, celoAlfajores } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const wagmiConfig = createConfig({
  chains: [celoAlfajores, celo],
  connectors: [injected()], // injected MUST be first — MiniPay auto-injects
  transports: {
    [celoAlfajores.id]: http(),
    [celo.id]: http(),
  },
});
