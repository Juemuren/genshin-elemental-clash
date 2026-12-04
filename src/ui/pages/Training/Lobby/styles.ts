import styled from "@emotion/styled";
import { motion } from "motion/react";
import { breakpoints } from "../../../styles/breakpoints";

export const Lobby = styled(motion.section)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 310px);
  gap: 1.2rem;
  align-items: start;

  .lobby-main {
    padding: 2rem 0;
  }
  
  .lobby-main p {
    margin-top: 0.8rem;
  }
  
  .character-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(108px, 1fr));
    gap: 0.65rem;
    margin-top: 1.7rem;
  }
  
  .character {
    min-height: 158px;
    display: grid;
    justify-items: start;
    align-content: end;
    gap: 0.45rem;
    background: linear-gradient(155deg, var(--element), var(--character-shade) 73%);
  }
  
  .character strong {
    font-size: 1.2rem;
  }
  
  .character span {
    color: var(--muted);
    font-size: 0.82rem;
  }
  
  .character[aria-pressed="true"] {
    border-color: var(--gold);
    box-shadow: inset 0 0 0 1px var(--gold);
  }
  
  .character-detail {
    display: grid;
    gap: 1rem;
    border-top-color: var(--gold);
  }

  @media (max-width: ${breakpoints.compact}px) {
    grid-template-columns: 1fr;

    .lobby-main {
      padding: 0.4rem 0;
    }

    .character {
      min-height: 110px;
    }
  }
`;
