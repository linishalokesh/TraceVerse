import { createContext, useContext } from "react";

export const GraphContext = createContext(null);

export function useGraph() {
  const context = useContext(GraphContext);

  if (!context) {
    throw new Error(
      "useGraph must be used inside GraphProvider"
    );
  }

  return context;
}