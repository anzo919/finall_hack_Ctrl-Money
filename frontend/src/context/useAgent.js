import { createContext, useContext } from 'react'

export const AgentContext = createContext(null)

/** `runSteps(steps)`, `stopAgent()`, `isRunning`, `state` — plus what the overlay draws. See AgentContext.jsx. */
export const useAgent = () => useContext(AgentContext)
