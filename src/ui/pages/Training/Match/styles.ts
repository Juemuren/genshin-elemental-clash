import styled from "@emotion/styled";
import { motion } from "motion/react";
import { breakpoints } from "../../../styles/breakpoints";

export const Board = styled(motion.section)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 1rem;
  @media (max-width: ${breakpoints.board}px) { grid-template-columns: 1fr; }

  .arena {
    display: grid;
    align-content: start;
    gap: 1rem;
    min-width: 0;
  }
  
  .arena-top,
  .health-label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.6rem;
  }
  
  .arena-top h1 {
    font-size: clamp(1.55rem, 3vw, 2.2rem);
  }
  
  .arena-top p {
    margin-top: 0.25rem;
  }
  
  .pile {
    display: flex;
    gap: 0.7rem;
    color: var(--muted);
    font-size: 0.9rem;
    white-space: nowrap;
  }
  
  .pile strong {
    color: var(--gold);
  }
  
  .fighters {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.8rem;
  }
  
  .fighter {
    display: grid;
    gap: 0.65rem;
    background: linear-gradient(125deg, var(--element), var(--panel) 72%);
  }
  
  .health-label {
    color: var(--white);
    font-size: 0.9rem;
  }
  
  progress {
    width: 100%;
    height: 8px;
    border: 0;
    border-radius: 8px;
    overflow: hidden;
    background: var(--meter-track);
    accent-color: var(--gold);
  }
  
  progress::-webkit-progress-bar {
    background: var(--meter-track);
  }
  
  progress::-webkit-progress-value {
    background: var(--gold);
  }
  
  progress::-moz-progress-bar {
    background: var(--gold);
  }
  
  .fighter-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 0.7rem;
    color: var(--stat-text);
    font-size: 0.88rem;
  }
  
  .aura {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
  }
  
  .aura .element-icon {
    width: 1rem;
    height: 1rem;
  }
  
  .corpses {
    font-size: 0.85rem;
  }
  
  .controls,
  .outcome {
    display: grid;
    justify-items: start;
    gap: 0.65rem;
  }
  
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  
  .hand-heading {
    margin-bottom: 0.6rem;
  }
  
  .hand {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
    gap: 0.55rem;
    align-items: stretch;
  }
  
  .play-card {
    background: var(--card);
    color: var(--card-text);
    position: relative;
    min-height: 157px;
    display: grid;
    text-align: left;
    gap: 0.32rem;
    align-content: start;
    padding: 0.7rem;
    border: 2px solid transparent;
  }
  
  .play-card:hover:not(:disabled),
  .play-card[aria-pressed="true"] {
    border-color: var(--card-border);
  }

  .play-card[aria-pressed="true"] {
    background: var(--card-selected);
  }
  
  .card-top {
    display: flex;
    justify-content: space-between;
    font-size: 0.82rem;
    font-weight: 650;
  }
  
  .card-symbol {
    font-size: 1.7rem;
    line-height: 1;
  }
  
  .card-symbol,
  .card-face-value {
    color: var(--suit-color, inherit);
  }
  
  .play-card small {
    line-height: 1.4;
    font-size: 0.8rem;
  }
  
  .pick-index {
    position: absolute;
    inset: auto 0.4rem 0.4rem auto;
    border-radius: 50%;
    width: 1.4rem;
    height: 1.4rem;
    display: grid;
    place-items: center;
    background: var(--selection);
    color: var(--white);
  }
  
  .sidebar {
    display: grid;
    gap: 0.7rem;
    align-content: start;
  }
  
  .log-panel h2,
  .skill-panel h2 {
    margin-bottom: 0.7rem;
  }
  
  .log {
    height: 200px;
    overflow: auto;
    color: var(--muted);
    font-size: 0.9rem;
    line-height: 1.5;
  }
  
  .log div {
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--line);
  }
  
  .leave {
    justify-self: start;
  }
  
  .leave-confirm p {
    margin-bottom: 0.6rem;
  }

  @media (max-width: ${breakpoints.compact}px) {
    .pile {
      flex-direction: column;
      gap: 0.1rem;
    }

    .hand {
      grid-template-columns: repeat(auto-fill, minmax(115px, 1fr));
    }
  }
`;
