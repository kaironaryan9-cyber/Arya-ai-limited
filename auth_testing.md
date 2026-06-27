# ARYA AI Auth Testing Playbook

## Create Test User & Session
```bash
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  is_guest: false,
  is_admin: false,
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Test Backend
- GET `/api/auth/me` with `Authorization: Bearer <token>` → 200 user data
- POST `/api/auth/guest` → returns guest session
- POST `/api/chat/stream` → SSE stream

## Browser Testing
```js
await page.context.add_cookies([{
  "name": "session_token", "value": "YOUR_TOKEN",
  "domain": "your-app.com", "path": "/",
  "httpOnly": true, "secure": true, "sameSite": "None"
}]);
```
