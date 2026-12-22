// Id formats the daemon hands out; a step or input that does not match is refused.
export const AGENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const WORKSPACE_ID = /^wks_[0-9a-f]+$/;
export const PROJECT_ID = /^prj_[0-9a-f]+$/;
