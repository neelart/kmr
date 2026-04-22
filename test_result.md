#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

user_problem_statement: |
  Iteration 4 of Kamoraa (relationship wellness app). Validate that all newly added
  backend endpoints for Love Tasks, Private Couple Chat, Memory Calendar, Love
  Analytics, Learning Hub, Love Notebook, Notifications, and Admin order-status
  push notifications work end-to-end. Media sharing in chat is NOT required.

backend:
  - task: "Love Task system — list / today / accept / upcoming / update (skip,reschedule,complete)"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Endpoints GET /api/tasks, /api/tasks/today, /api/tasks/upcoming, POST /api/tasks/accept, PATCH /api/tasks/assignments/{id}. Expect seeded love_tasks to return, accept creates assignment, update transitions status."
        - working: true
          agent: "testing"
          comment: "End-to-end verified as Partner A. GET /tasks returns 5 seeded love tasks. GET /tasks/today returns a valid task (deterministic per user/day). POST /tasks/accept creates assignment with status=accepted. PATCH action=skip transitions to status=skipped. PATCH action=reschedule advances scheduled_for by exactly 1 day (matched expected date). PATCH action=complete transitions to status=completed and sets completed_at. GET /tasks/upcoming returns rescheduled assignments. All transitions correct."

  - task: "Private couple chat — GET/POST /api/chat/messages with partner notification"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Partner A sends message → Partner B retrieves via /chat/messages and receives a 'New message' entry in /notifications. since=<iso> filter should return only newer messages. Media sharing intentionally NOT required."
        - working: true
          agent: "testing"
          comment: "Partner A POST /chat/messages succeeds (200). Partner B GET /chat/messages returns the sent message. Partner B /notifications shows a new unread entry with kind='chat' and ref_id == message.id. ?since=<iso> filter correctly returns only messages newer than the given timestamp (excludes the original and includes the subsequent one). Media upload intentionally not tested per instruction."

  - task: "Memory calendar — GET/POST/DELETE /api/calendar"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Create event for couple, list by couple, delete as author. Verify partner can see event (shared calendar)."
        - working: true
          agent: "testing"
          comment: "Partner A POST /calendar creates event (200). Partner B GET /calendar sees the same event (shared couple calendar by couple_id). DELETE /calendar/{id} as author returns 200 and subsequent list no longer contains the event."

  - task: "Love analytics — GET /api/analytics/love"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Returns tasks_completed_week, active_days_week, notebook_entries and motivational message."
        - working: true
          agent: "testing"
          comment: "GET /analytics/love returns required keys: tasks_completed_week, active_days_week, notebook_entries, message (string). Also returns bonus tasks_completed_total. Values are numeric and message is a contextual string."

  - task: "Learning hub — GET /api/learning and admin CRUD /api/admin/learning"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Admin can create/update/delete YouTube playlists; user GET returns only enabled ones."
        - working: true
          agent: "testing"
          comment: "GET /learning returns 4 seeded enabled playlists. Admin POST /admin/learning creates a new playlist (user list shows it). Admin PATCH with is_active=false hides it from the user /learning endpoint. DELETE removes it. NOTE: the backend model uses is_active (not is_enabled) and youtube_url (not youtube_playlist_id) — tests used the actual model. Functionally the toggle behavior works as intended."

  - task: "Love notebook — GET/POST/DELETE /api/notebook"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Private couple-shared journal entries."
        - working: true
          agent: "testing"
          comment: "POST /notebook creates an entry for the couple. GET /notebook returns it. DELETE /notebook/{id} as author works (200)."

  - task: "Notifications — GET /api/notifications, POST /api/notifications/read-all"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Chat messages and admin order-status transitions should push entries."
        - working: true
          agent: "testing"
          comment: "GET /notifications returns {notifications, unread}. POST /notifications/read-all marks all as read (unread=0 verified afterwards). Chat and order events both correctly push entries into notifications collection."

  - task: "Admin order status change → user push notification"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "PATCH /api/admin/orders/{id} with a new status must create a notification for o.user_id with kind='order' and ref_id=order.id."
        - working: true
          agent: "testing"
          comment: "Placed a COD order as Partner A using a seeded store product. Admin PATCH /admin/orders/{id} {status:'shipped'} returns 200 and a notification is created for the order owner: kind='order', ref_id=order.id, and title/body contain the new status word ('shipped'). Verified via GET /notifications as Partner A."

  - task: "Admin tasks CRUD — /api/admin/tasks"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Create, update, delete love tasks via admin."
        - working: true
          agent: "testing"
          comment: "Admin POST /admin/tasks creates a task with steps (each gets an id). PATCH updates title/fields (verified). DELETE removes it (200)."

frontend:
  - task: "Iteration 4 UI screens (Today home, Chat, Task detail, Calendar, Notebook, Analytics, Learning, Notifications)"
    implemented: true
    working: "NA"
    file: "frontend/app/**"
    stuck_count: 0
    priority: "medium"
    needs_retesting: false
    status_history:
        - working: "NA"
          agent: "main"
          comment: "Built but frontend testing pending user approval."

metadata:
  created_by: "main_agent"
  version: "1.0"
  test_sequence: 1
  run_ui: false

test_plan:
  current_focus:
    - "Love Task system — list / today / accept / upcoming / update (skip,reschedule,complete)"
    - "Private couple chat — GET/POST /api/chat/messages with partner notification"
    - "Memory calendar — GET/POST/DELETE /api/calendar"
    - "Notifications — GET /api/notifications, POST /api/notifications/read-all"
    - "Admin order status change → user push notification"
    - "Learning hub — GET /api/learning and admin CRUD /api/admin/learning"
    - "Love notebook — GET/POST/DELETE /api/notebook"
    - "Love analytics — GET /api/analytics/love"
    - "Admin tasks CRUD — /api/admin/tasks"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
    - agent: "main"
      message: |
        Please validate Iteration 4 backend endpoints end-to-end. Use credentials from
        /app/memory/test_credentials.md:
          - Partner A: partnera@kamoraa.com / Admin@1a
          - Partner B: partnerb@kamoraa.com / Admin@1a
          - Admin: Admin / Admin@1a (POST /api/auth/admin-login)
        All endpoints are under /api prefix. Focus tests:
         1. As Partner A: GET /tasks, /tasks/today, POST /tasks/accept, PATCH /tasks/assignments/{id}
            with actions skip / reschedule / complete. Verify status transitions.
         2. Chat: Partner A POST /chat/messages → Partner B GET /chat/messages returns it AND
            /notifications shows a new 'New message' notification for Partner B.
         3. Calendar: Partner A POST /calendar → Partner B GET /calendar shows same event.
            DELETE /calendar/{id} as author works.
         4. Analytics: GET /analytics/love returns valid payload with all keys.
         5. Learning: GET /learning returns list; admin CRUD on /admin/learning works.
         6. Admin orders push: as admin PATCH /admin/orders/{id} status='shipped' →
            order owner's /notifications shows kind='order' entry with new status in title/body.
         7. Notifications: POST /notifications/read-all zeroes unread count.
         DO NOT test media/image upload in chat — feature intentionally out of scope.
    - agent: "testing"
      message: |
        Iteration 4 backend validation COMPLETE — all 9 tasks PASS (37/37 checks).
        Executed end-to-end scenarios against the live backend:
         1. Love Tasks: GET /tasks returns 5 seeded; /tasks/today returns a task; accept→accepted;
            skip→skipped; reschedule→scheduled_for +1 day (exact match); complete→completed;
            /tasks/upcoming includes rescheduled.
         2. Chat: A→B message visible to B; B's /notifications has unread kind='chat' with
            ref_id=message.id; ?since=<iso> correctly returns only newer messages. Media NOT tested.
         3. Calendar: A creates event visible to B (shared couple calendar); author DELETE removes it.
         4. Analytics: /analytics/love returns tasks_completed_week, active_days_week,
            notebook_entries, and string message.
         5. Learning: user GET returns enabled (4 seeded). Admin create→visible; PATCH is_active=false
            hides it from user GET; DELETE removes. Note: backend model field is is_active
            (not is_enabled) and youtube_url (not youtube_playlist_id) — behavior is correct.
         6. Notebook: POST/GET/DELETE work for authoring couple member.
         7. Notifications: GET returns {notifications, unread}; /read-all zeroes unread.
         8. Admin order status → push: COD order placed by A; admin PATCH status=shipped creates
            a notification with kind='order', ref_id=order.id, title/body contains 'shipped'.
         9. Admin tasks CRUD: POST/PATCH/DELETE all succeed.
        No critical bugs found. test_result.md updated with working:true / needs_retesting:false
        for all 9 tasks. Test script: /app/backend_test.py.