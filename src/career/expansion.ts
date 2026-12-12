import type { GovernmentState } from './governmentTypes';
import type { LifeState } from './lifeTypes';
import type { MilitaryState } from './militaryTypes';

/** 与训练营完全独立的完整生涯扩展，旧自由卷宗可在载入入口迁移。 */
export interface FullCareer {
  version: 1;
  government: GovernmentState;
  life: LifeState;
  military: MilitaryState;
}
