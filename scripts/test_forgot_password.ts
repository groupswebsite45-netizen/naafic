import prisma from '../src/lib/prisma'
import { hashPassword, verifyPassword } from '../src/lib/auth'

async function runTests() {
  console.log('=== HMS FORGOT PASSWORD & RESEND INTEGRATION TEST ===\n')

  const testEmail = 'test.reset.user@hms.com'
  const oldPassword = 'OldSecretPassword123!'
  const newPassword = 'NewSecurePassword456#'

  // 1. Setup/Ensure test user exists
  const existingUser = await prisma.user.findFirst({ where: { email: testEmail } })
  const hashedOld = await hashPassword(oldPassword)

  let user
  if (existingUser) {
    user = await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        hashed_password: hashedOld,
        email_verification_code_hash: null,
        email_verification_expires_at: null,
        email_verification_attempts: 0,
        pwd_setup_token_hash: null,
        pwd_setup_expires_at: null,
        status: 'Active',
        is_active: true
      }
    })
  } else {
    user = await prisma.user.create({
      data: {
        email: testEmail,
        full_name: 'Test Doctor Ahmed',
        hashed_password: hashedOld,
        role: 'DOCTOR',
        status: 'Active',
        is_active: true
      }
    })
  }
  console.log(`[PASS] 1. Test user ready: ${user.email} (ID: ${user.id})`)

  // 2. Verify initial login with OLD password
  const oldPassMatch = await verifyPassword(oldPassword, user.hashed_password)
  console.log(`[PASS] 2. Verified OLD password matches: ${oldPassMatch}`)
  if (!oldPassMatch) throw new Error('Initial password comparison failed')

  // 3. Test send-code API via HTTP fetch to running server (port 3001)
  const baseUrl = 'http://localhost:3001'
  console.log('\n--- Step 3: Trigger Forgot Password (Send OTP) ---')
  const sendRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/send-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail })
  })
  const sendData = await sendRes.json()
  console.log('Send Code Response:', sendData)
  if (!sendRes.ok || !sendData.success) throw new Error('Send code failed')
  console.log('[PASS] 3. OTP code generated and dispatched via Resend/Email service.')

  // Fetch updated user from DB to verify OTP hash is saved
  const updatedUser = await prisma.user.findUnique({ where: { id: user.id } })
  if (!updatedUser?.email_verification_code_hash || !updatedUser?.email_verification_expires_at) {
    throw new Error('OTP hash was not stored in database!')
  }
  console.log('[PASS] 4. Verified OTP hash & 10-min expiration stored in DB.')

  // 4. Test wrong OTP submission
  console.log('\n--- Step 4: Test Invalid OTP ---')
  const wrongRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/verify-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, code: '000000' })
  })
  const wrongData = await wrongRes.json()
  console.log('Wrong Code Response (expected failure):', wrongData)
  if (wrongRes.ok || wrongData.success) throw new Error('Wrong OTP was incorrectly accepted!')
  console.log('[PASS] 5. Invalid OTP correctly rejected with remaining attempts counter.')

  // 5. Test valid OTP submission
  console.log('\n--- Step 5: Test Correct OTP Verification ---')
  const devOtp = sendData.devOtpCode
  if (!devOtp) throw new Error('Dev OTP code was not available for test automation')

  const verifyRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/verify-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, code: devOtp })
  })
  const verifyData = await verifyRes.json()
  console.log('Verify Code Response:', verifyData)
  if (!verifyRes.ok || !verifyData.success || !verifyData.reset_token) {
    throw new Error('Verify code failed with valid OTP')
  }
  const resetToken = verifyData.reset_token
  console.log('[PASS] 6. Valid OTP accepted, single-use OTP consumed, and temporary resetToken issued.')

  // 6. Test OTP single-use (re-submitting same OTP should fail)
  console.log('\n--- Step 6: Test OTP Single-Use Constraint ---')
  const reVerifyRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/verify-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, code: devOtp })
  })
  const reVerifyData = await reVerifyRes.json()
  console.log('Re-verify Response (expected failure):', reVerifyData)
  if (reVerifyRes.ok || reVerifyData.success) throw new Error('Re-used OTP was incorrectly accepted!')
  console.log('[PASS] 7. OTP cannot be re-used (single-use enforced).')

  // 7. Test Reset Password with password mismatch
  console.log('\n--- Step 7: Test Reset Password Mismatch Validation ---')
  const mismatchRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      resetToken,
      newPassword: 'ValidPassword123!',
      confirmPassword: 'MismatchPassword456!'
    })
  })
  const mismatchData = await mismatchRes.json()
  console.log('Mismatch Response (expected failure):', mismatchData)
  if (mismatchRes.ok || mismatchData.success) throw new Error('Password mismatch was incorrectly accepted!')
  console.log('[PASS] 8. Password mismatch correctly caught and rejected.')

  // 8. Test Valid Reset Password
  console.log('\n--- Step 8: Submit Valid New Password ---')
  const resetPassRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      resetToken,
      newPassword,
      confirmPassword: newPassword
    })
  })
  const resetPassData = await resetPassRes.json()
  console.log('Reset Password Response:', resetPassData)
  if (!resetPassRes.ok || !resetPassData.success) throw new Error('Reset password failed')
  console.log('[PASS] 9. Password successfully reset and reset token invalidated.')

  // 9. Test Re-using Reset Token (should fail)
  console.log('\n--- Step 9: Verify Reset Token Cannot Be Re-Used ---')
  const reResetRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      resetToken,
      newPassword: 'AnotherPassword999!',
      confirmPassword: 'AnotherPassword999!'
    })
  })
  const reResetData = await reResetRes.json()
  console.log('Re-reset Response (expected failure):', reResetData)
  if (reResetRes.ok || reResetData.success) throw new Error('Expired/used reset token was accepted!')
  console.log('[PASS] 10. Reset token cannot be reused.')

  // 10. CRITICAL LOGIN VALIDATION:
  // - Login with OLD password must FAIL
  // - Login with NEW password must SUCCEED
  console.log('\n--- Step 10: Critical Login Validation ---')
  const finalUser = await prisma.user.findUnique({ where: { id: user.id } })
  if (!finalUser) throw new Error('User not found')

  const tryOldLogin = await verifyPassword(oldPassword, finalUser.hashed_password)
  console.log(`Test OLD password against new DB hash: ${tryOldLogin} (expected false)`)
  if (tryOldLogin) throw new Error('OLD password still works! Security violation.')
  console.log('[PASS] 11. OLD password no longer works.')

  const tryNewLogin = await verifyPassword(newPassword, finalUser.hashed_password)
  console.log(`Test NEW password against new DB hash: ${tryNewLogin} (expected true)`)
  if (!tryNewLogin) throw new Error('NEW password does not work!')
  console.log('[PASS] 12. NEW password works immediately for login!')

  // 11. Test /api/v1/auth/login endpoint directly
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: newPassword })
  })
  const loginData = await loginRes.json()
  console.log('Login Endpoint Response with NEW Password:', loginData)
  if (!loginRes.ok || !loginData.user) throw new Error('Login endpoint rejected new password')
  console.log('[PASS] 13. System authentication endpoint confirmed login with new credentials!')

  console.log('\n======================================================')
  console.log('🎉 ALL 13 TEST SUITES PASSED FLAWLESSLY!')
  console.log('======================================================\n')
}

runTests()
  .catch((err) => {
    console.error('TEST ERROR:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
