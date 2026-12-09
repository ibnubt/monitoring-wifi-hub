declare global { namespace App { interface Locals { user: import('#lib/types.js').User | null; sid: string | null } } }
export {};
