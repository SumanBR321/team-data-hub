import { apiRoute, query } from "@/lib/api";
import { FindingFilters, listFindings } from "@/services/findings";

// GET /api/findings?filter=mine|needs_reassignment&repo=&severity=&status=&hide_dev=&team=  — the fix queue
export const GET = apiRoute((user, req) => listFindings(user, FindingFilters.parse(query(req))));
