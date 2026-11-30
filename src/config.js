export const STORAGE_KEY = "growth30.planner.v1";
export const DISMISS_KEY = "growth30.reminder.dismissed.";
export const DEFAULT_OWNER = "Vishal";
export const PRIORITIES = ["High", "Medium", "Low"];
export const STATUSES = ["Scheduled", "In progress", "Completed"];
export const MAX_DAILY_OPEN = 6;
export const SESSION_KEY = "webster.wave.session.v1";
export const UI_KEY = "webster.wave.ui.v1";
export const MARKETING_CHANNELS = ["Instagram", "Facebook", "LinkedIn", "X", "YouTube", "Website"];
export const PUBLISHING_ACCOUNTS = {
  Instagram: ["Webster Solutions"],
  Facebook: ["Webster Solutions"],
  LinkedIn: ["Webster Solutions"],
  X: ["Webster Solutions"],
  YouTube: ["Webster Solutions"],
};
export const BLOG_TYPES = ["Life at Webster", "General Blog"];
export const CONTENT_LIFECYCLE = ["Draft", "In Production", "Ready for Review", "Approved", "Scheduled", "Published"];
export const PUBLISHING_STATUSES = CONTENT_LIFECYCLE;
export const CONTENT_OBJECTIVES = ["Brand Awareness", "Engagement", "Lead Generation", "Education", "Brand Authority", "Service Promotion", "Employer Branding", "Social Proof", "Community Building"];
export const CONTENT_FORMATS = ["Reel", "Carousel", "Static Post", "Blog", "Video", "Short"];
export const CONTENT_TEMPLATES = {
  "Social post": ["Define the message", "Draft the copy", "Prepare the creative", "Review and approve", "Schedule publishing"],
  "Static Post": ["Define the message", "Draft the copy", "Prepare the creative", "Review and approve", "Schedule publishing"],
  Carousel: ["Define the narrative", "Outline the slides", "Write slide copy", "Design the carousel", "Review and approve", "Schedule publishing"],
  Creative: ["Confirm the objective", "Write the brief", "Create the visual", "Review brand alignment", "Approve and export"],
  Reel: ["Define the hook", "Write the script", "Record footage", "Edit and caption", "Review and approve", "Schedule publishing"],
  Short: ["Define the hook", "Write the script", "Record footage", "Edit and caption", "Review and approve", "Schedule publishing"],
  Blog: ["Define the angle and keyword", "Create the outline", "Write the draft", "Edit and review", "Add media and metadata", "Schedule publishing"],
  Video: ["Define the concept", "Write the script", "Plan the shoot", "Record footage", "Edit the video", "Review and approve", "Schedule publishing"],
};
export const BUSINESS_ACTIVITY_TEMPLATES = {
  Meeting: ["Confirm participants and objective", "Prepare agenda and context", "Complete the meeting", "Record decisions", "Assign next actions"],
  Call: ["Review contact context", "Prepare talking points", "Complete the call", "Record notes", "Set the next action"],
  Outreach: ["Research the contact", "Personalise the message", "Send outreach", "Schedule follow-up", "Record the response"],
  Research: ["Define the research question", "Collect reliable sources", "Summarise findings", "Record recommendations"],
  "Follow-up": ["Review the previous interaction", "Prepare a relevant follow-up", "Send or complete follow-up", "Record the response", "Set the next action"],
  "General Task": ["Define the expected outcome", "Complete the work", "Review the result", "Record the next action"],
};

export const VERTICAL_TEMPLATES = {
  "Local Business Development": ["Shortlist the business", "Complete research", "Establish contact", "Complete visit or meeting", "Send follow-up", "Record next step"],
  "Existing Network": ["Select the contact", "Review context", "Prepare a relevant message", "Send message", "Complete follow-up", "Record outcome"],
  "Past Client Development": ["Review past work", "Identify a relevant opportunity", "Prepare the approach", "Send message", "Complete follow-up", "Record outcome"],
  "Direct Outreach": ["Research the business", "Identify the right contact", "Personalise the message", "Send outreach", "Schedule follow-up", "Record outcome"],
  Inbound: ["Review enquiry", "Send initial response", "Document requirements", "Qualify opportunity", "Set next action"],
  Partnerships: ["Research partner fit", "Define mutual value", "Prepare proposal", "Start conversation", "Agree next steps", "Record outcome"],
  Marketing: ["Define objective and audience", "Draft content", "Prepare creative", "Review and approve", "Publish", "Record results"],
  "Events & Networking": ["Select event", "Register", "Set networking goals", "Prepare talking points", "Attend", "Follow up with contacts"],
};

export const DEFAULT_VERTICALS = Object.keys(VERTICAL_TEMPLATES);
export const PLATFORM_SUGGESTIONS = ["LinkedIn", "Instagram", "Facebook", "Twitter / X", "Life at Webster Blog", "General Blog", "YouTube", "Email", "Phone", "WhatsApp", "Website", "Quora", "Pinterest", "In person"];
export const ACTIVITY_TYPE_SUGGESTIONS = ["Post", "Article", "Reel / Short", "Q&A", "Email", "Call", "Meeting", "Visit", "Follow-up", "Research", "Proposal", "Event"];
export const CATEGORY_SUGGESTIONS = ["Awareness", "Engagement", "Lead generation", "Relationship", "Conversion", "Retention", "Partnership", "Networking"];
