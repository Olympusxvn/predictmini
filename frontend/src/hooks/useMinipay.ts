import { useEffect, useState } from "react";

/**
 * Returns true if running inside MiniPay wallet browser.
 * Used to hide any external connect-wallet UI.
 */
export function useIsMinipay(): boolean {
  const [isMinipay, setIsMinipay] = useState(false);
  useEffect(() => {
    const eth = (window as any).ethereum;
    if (eth && eth.isMiniPay) setIsMinipay(true);
  }, []);
  return isMinipay;
}
