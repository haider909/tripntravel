'use client';

import { createContext, useContext } from 'react';

/** The ways to pay that have saved details, read once for every page in the root layout. */
const PayWays = createContext<string[]>(['Bank transfer']);

export const PayWaysProvider = PayWays.Provider;
export const usePayWays = () => useContext(PayWays);
