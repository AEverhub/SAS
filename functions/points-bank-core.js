(function () {
function toFirebaseChildKey(value) {
        return encodeURIComponent(String(value || '').trim().toLowerCase()).replace(/\./g, '%2E');
}

const POINTS_BANK_DEFAULT = { version: 1, treasuryEmail: '', wallets: {}, purchaseCounts: { accounts: {}, devices: {} }, loanLimits: {}, loans: {}, ledger: {}, currencyWallets: {}, currencyOffers: {}, currencyLedger: {}, currencyOps: {}, operationReceipts: {} };
const pointsBankKey = email => toFirebaseChildKey(email) || '_unknown';
const roundPoints = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const cleanPointsBank = current => ({
        ...POINTS_BANK_DEFAULT,
        ...(current && typeof current === 'object' ? current : {}),
        wallets: current?.wallets || {},
        purchaseCounts: { accounts: current?.purchaseCounts?.accounts || {}, devices: current?.purchaseCounts?.devices || {} },
        loanLimits: current?.loanLimits || {},
        loans: current?.loans || {},
        ledger: current?.ledger || {},
        currencyWallets: current?.currencyWallets || {},
        currencyOffers: current?.currencyOffers || {},
        currencyLedger: current?.currencyLedger || {},
        currencyOps: current?.currencyOps || {},
        operationReceipts: current?.operationReceipts || {}
    });
const bankDateKey = () => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const values = {}; parts.forEach(part => { if (part.type !== 'literal') values[part.type] = part.value; });
        return `${values.year}-${values.month}-${values.day}`;
    };
const newBankId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
const newWallet = () => ({ permanent: 0, timedLots: [] });
const bankWallet = (bank, email) => {
    const key = pointsBankKey(email);
        bank.wallets ||= {};
        if (!bank.wallets[key] || typeof bank.wallets[key] !== 'object' || Array.isArray(bank.wallets[key])) bank.wallets[key] = newWallet();
        if (!Array.isArray(bank.wallets[key].timedLots)) bank.wallets[key].timedLots = [];
        bank.wallets[key].permanent = roundPoints(Math.max(0, Number(bank.wallets[key].permanent) || 0));
        return bank.wallets[key];
    };
const cleanWalletLots = (wallet, now) => {
        wallet.timedLots = wallet.timedLots.filter(lot => Number(lot.amount) > 0.0001 && (!Number(lot.expiresAt) || Number(lot.expiresAt) > now));
        wallet.timedLots.sort((a, b) => (Number(a.expiresAt) || Number.MAX_SAFE_INTEGER) - (Number(b.expiresAt) || Number.MAX_SAFE_INTEGER));
    };
const walletBalances = (wallet, now) => {
        cleanWalletLots(wallet, now);
        return {
            permanent: roundPoints(wallet.permanent),
            timed: roundPoints(wallet.timedLots.reduce((sum, lot) => sum + Number(lot.amount || 0), 0))
        };
    };
const walletTotal = (wallet, now) => {
    const balances = walletBalances(wallet, now);
        return roundPoints(balances.permanent + balances.timed);
    };
const addLedger = (bank, record, now) => {
    const id = newBankId();
        bank.ledger[id] = { id, at: now, ...record };
        return id;
    };
const creditPermanent = (wallet, amount) => { wallet.permanent = roundPoints(wallet.permanent + Number(amount || 0)); };
const creditTimed = (wallet, amount, expiresAt, source, now) => {
    const value = roundPoints(Number(amount) || 0);
        if (value <= 0) return null;
    const lot = { id: newBankId(), amount: value, expiresAt: Number(expiresAt) || null, createdAt: now, source: String(source || '') };
        wallet.timedLots.push(lot);
        wallet.timedLots.sort((a, b) => (Number(a.expiresAt) || Number.MAX_SAFE_INTEGER) - (Number(b.expiresAt) || Number.MAX_SAFE_INTEGER));
        return lot;
    };
const deductTimed = (wallet, amount, now) => {
        cleanWalletLots(wallet, now);
        let remaining = roundPoints(amount);
    const used = [];
        for (const lot of wallet.timedLots) {
            if (remaining <= 0.0001) break;
        const take = roundPoints(Math.min(Number(lot.amount), remaining));
            if (take <= 0) continue;
            lot.amount = roundPoints(Number(lot.amount) - take);
            remaining = roundPoints(remaining - take);
            used.push({ type: 'timed', amount: take, expiresAt: Number(lot.expiresAt) || null });
        }
        cleanWalletLots(wallet, now);
        return { paid: roundPoints(amount - Math.max(0, remaining)), remaining, used };
    };
const deductWallet = (wallet, amount, now, policy = 'timed-first') => {
    const requested = roundPoints(amount);
    const balances = walletBalances(wallet, now);
    const available = policy === 'permanent-only' ? balances.permanent : policy === 'timed-only' ? balances.timed : roundPoints(balances.permanent + balances.timed);
        if (roundPoints(available) < requested) return { ok: false, balance: roundPoints(available), used: [] };
        let remaining = requested;
    const used = [];
        if (policy !== 'permanent-only') {
        const timed = deductTimed(wallet, remaining, now);
            used.push(...timed.used);
            remaining = timed.remaining;
        }
        if (remaining > 0.0001 && policy !== 'timed-only') {
        const take = roundPoints(Math.min(wallet.permanent, remaining));
            wallet.permanent = roundPoints(wallet.permanent - take);
            remaining = roundPoints(remaining - take);
            if (take > 0) used.push({ type: 'permanent', amount: take, expiresAt: null });
        }
        return { ok: remaining <= 0.0001, balance: roundPoints(balances.permanent + balances.timed), used };
    };
const outstandingLoans = (bank, email) => Object.values(bank.loans).filter(loan => pointsBankKey(loan.userEmail) === pointsBankKey(email) && Number(loan.remainingPrincipal || 0) + Number(loan.remainingFee || 0) > 0.0001 && loan.status !== 'paid');
const loanDebt = loan => roundPoints(Number(loan.remainingPrincipal || 0) + Number(loan.remainingFee || 0));
const applyLoanRepayment = (bank, email, amount, now, reason, timedOnly = false) => {
    const wallet = bankWallet(bank, email);
        let available = roundPoints(amount);
        let paidTotal = 0;
    const loans = outstandingLoans(bank, email).sort((a, b) => Number(a.dueAt) - Number(b.dueAt));
        for (const loan of loans) {
            if (available <= 0.0001) break;
        const due = loanDebt(loan);
        const payment = roundPoints(Math.min(due, available));
            let actual = 0;
            let usedParts = [];
            if (timedOnly) {
            const timedDebit = deductTimed(wallet, payment, now);
                actual = timedDebit.paid;
                usedParts = timedDebit.used;
            } else {
            const timedDebit = deductTimed(wallet, payment, now);
                usedParts = timedDebit.used.slice();
                let remaining = timedDebit.remaining;
            const permanentDebit = roundPoints(Math.min(wallet.permanent, remaining));
                wallet.permanent = roundPoints(wallet.permanent - permanentDebit);
                remaining = roundPoints(remaining - permanentDebit);
                actual = roundPoints(payment - remaining);
                if (permanentDebit > 0) usedParts.push({ type: 'permanent', amount: permanentDebit, expiresAt: null });
            }
            if (actual <= 0) break;
            let left = roundPoints(actual);
        const principalPaid = roundPoints(Math.min(Number(loan.remainingPrincipal || 0), left));
            loan.remainingPrincipal = roundPoints(Number(loan.remainingPrincipal || 0) - principalPaid);
            left = roundPoints(left - principalPaid);
            loan.remainingFee = roundPoints(Math.max(0, Number(loan.remainingFee || 0) - left));
            available = roundPoints(available - actual);
            paidTotal = roundPoints(paidTotal + actual);
            loan.updatedAt = now;
            if (loanDebt(loan) <= 0.0001) { loan.remainingPrincipal = 0; loan.remainingFee = 0; loan.status = 'paid'; loan.paidAt = now; }
            else if (Number(loan.dueAt) <= now) loan.status = 'overdue';
            creditPermanent(bankWallet(bank, bank.treasuryEmail), actual);
            addLedger(bank, { type: 'loan_repayment', userEmail: email, loanId: loan.id, amount: actual, parts: usedParts, reason: reason || '積分自動還款' }, now);
        }
        return roundPoints(paidTotal);
    };
const autoRepayFromTimed = (bank, email, amount, now, reason) => applyLoanRepayment(bank, email, amount, now, reason, true);
const settleDueLoans = (bank, email, now) => {
        bankWallet(bank, email);
    const dueLoans = outstandingLoans(bank, email).filter(loan => Number(loan.dueAt) <= now).sort((a, b) => Number(a.dueAt) - Number(b.dueAt));
        for (const loan of dueLoans) {
        const due = loanDebt(loan);
            if (due <= 0.0001) continue;
            applyLoanRepayment(bank, email, due, now, '到期自動扣款');
            if (loanDebt(loan) > 0.0001) loan.status = 'overdue';
        }
    };
const createBankLoan = (bank, email, amount, now, loanReason = '用於題庫或複習的急難救助積分') => {
    const principal = roundPoints(Number(amount) || 0);
        if (principal <= 0) return { ok: false, reason: 'invalid_amount' };
        settleDueLoans(bank, email, now);
    const loans = outstandingLoans(bank, email);
        if (loans.some(loan => loan.status === 'overdue' || Number(loan.dueAt) <= now)) return { ok: false, reason: 'overdue' };
    const limit = roundPoints(Number(bank.loanLimits[pointsBankKey(email)]) || 0);
    const principalOutstanding = roundPoints(loans.reduce((sum, loan) => sum + Number(loan.remainingPrincipal || 0), 0));
        if (limit <= 0 || principal + principalOutstanding > limit + 0.0001) return { ok: false, reason: 'limit', limit, principalOutstanding };
    const fee = roundPoints(principal * 0.05);
    const id = newBankId();
        bank.loans[id] = {
            id, userEmail: email, principal, fee, remainingPrincipal: principal, remainingFee: fee,
            createdAt: now, dueAt: now + 30 * 24 * 60 * 60 * 1000, status: 'active', reason: loanReason
        };
        creditPermanent(bankWallet(bank, email), principal);
        addLedger(bank, { type: 'loan_issued', userEmail: email, loanId: id, amount: principal, fee, dueAt: bank.loans[id].dueAt, reason: loanReason }, now);
        return { ok: true, loan: bank.loans[id] };
    };
const purchaseStats = (bank, email, deviceId, key, today) => {
    const account = bank.purchaseCounts.accounts[pointsBankKey(email)]?.[key] || {};
    const device = bank.purchaseCounts.devices[String(deviceId || '_no_device')]?.[key] || {};
        return {
            accountDaily: account.dailyDate === today ? Number(account.dailyCount || 0) : 0,
            deviceDaily: device.dailyDate === today ? Number(device.dailyCount || 0) : 0,
            accountGlobal: Number(account.globalCount || 0),
            deviceGlobal: Number(device.globalCount || 0)
        };
    };
const setPurchaseStats = (bank, email, deviceId, key, today, stats) => {
    const accountKey = pointsBankKey(email);
    const deviceKey = String(deviceId || '_no_device');
        bank.purchaseCounts.accounts[accountKey] ||= {};
        bank.purchaseCounts.devices[deviceKey] ||= {};
        bank.purchaseCounts.accounts[accountKey][key] = { dailyDate: today, dailyCount: stats.accountDaily + 1, globalCount: stats.accountGlobal + 1 };
        bank.purchaseCounts.devices[deviceKey][key] = { dailyDate: today, dailyCount: stats.deviceDaily + 1, globalCount: stats.deviceGlobal + 1 };
    };
const doPointsActionInternal = (bank, action, payload, now) => {
    const email = String(payload.email || '').trim();
        if (action === 'setTreasury') {
        const adminEmail = String(payload.actorEmail || '').trim();
            if (payload.actorRole !== 'admin' || !adminEmail) return { ok: false, reason: 'not_admin' };
            bank.treasuryEmail = adminEmail;
            bankWallet(bank, bank.treasuryEmail);
            return { ok: true, changed: true };
        }
        if (action === 'buy' && payload.actorRole === 'admin') return { ok: true, changed: false, cost: 0, adminBypass: true };
        if (!bank.treasuryEmail && payload.actorRole === 'admin' && payload.actorEmail) {
            bank.treasuryEmail = String(payload.actorEmail).trim();
            bankWallet(bank, bank.treasuryEmail);
        }
        if (!bank.treasuryEmail && action === 'buy' && payload.treasuryEmail) {
            bank.treasuryEmail = String(payload.treasuryEmail).trim();
            if (bank.treasuryEmail) bankWallet(bank, bank.treasuryEmail);
        }
        if (!bank.treasuryEmail && action === 'refresh') return { ok: true, changed: false };
        if (!bank.treasuryEmail && !['adminGrant', 'adminDeduct', 'setLoanLimit', 'adminTreasuryAdjust'].includes(action)) return { ok: false, reason: 'treasury_not_configured' };
        if (email && bank.treasuryEmail) settleDueLoans(bank, email, now);
        if (action === 'refresh') return { ok: true, changed: true };
        if (action === 'buy') {
            if (!email) return { ok: false, reason: 'missing_user' };
        const code = String(payload.code || '').trim();
        const kind = payload.kind === 'review' ? 'review' : 'quiz';
        const key = kind === 'review' ? '__daily_review__' : code;
            if (!key || key === 'undefined') return { ok: false, reason: 'missing_code' };
        const mode = kind === 'review' ? 'time' : (payload.limit?.mode || 'time');
        const max = Math.max(1, parseInt(kind === 'review' ? 1 : payload.limit?.count, 10) || (kind === 'review' ? 1 : 10));
        const base = roundPoints(Math.max(0.01, Number(payload.basePrice) || 10) * (kind === 'review' ? 2 : 1));
        const today = bankDateKey();
        const stats = purchaseStats(bank, email, payload.deviceId, key, today);
            let cost = base;
        const capType = mode === 'global' ? 'global' : mode === 'none' ? 'none' : 'daily';
            if (mode === 'global' && (stats.accountGlobal >= max || stats.deviceGlobal >= max)) {
                return { ok: false, changed: false, reason: stats.accountGlobal >= max ? 'account_global_limit' : 'device_global_limit', stats, max };
            }
            if (mode === 'time' && Math.max(stats.accountDaily, stats.deviceDaily) >= max) {
            const over = Math.max(1, Math.max(stats.accountDaily, stats.deviceDaily) - max + 1);
            const multiplier = Math.pow(10, Math.min(over, 15));
                cost = roundPoints(Math.min(Number.MAX_SAFE_INTEGER, base * multiplier));
            }
            if (payload.expectedCost !== undefined && Math.abs(roundPoints(Number(payload.expectedCost)) - cost) > 0.001) {
                return { ok: false, changed: false, reason: 'price_changed', cost, stats, max };
            }
        const wallet = bankWallet(bank, email);
        const balance = walletTotal(wallet, now);
            let borrowed = 0;
            if (balance + 0.0001 < cost && payload.acceptLoan === true) {
                borrowed = roundPoints(cost - balance);
                if (payload.approvedLoanAmount !== undefined && borrowed > roundPoints(Number(payload.approvedLoanAmount)) + 0.0001) {
                    return { ok: false, changed: false, reason: 'loan_amount_changed', cost, balance, shortfall: borrowed, stats, max };
                }
            const loan = createBankLoan(bank, email, borrowed, now, `兌換${kind === 'review' ? '題庫複習' : '題庫作答'} ${code}`);
                if (!loan.ok) return { ok: false, changed: false, reason: loan.reason === 'limit' ? 'loan_limit' : loan.reason, cost, balance, shortfall: borrowed, loanLimit: loan.limit || 0, principalOutstanding: loan.principalOutstanding || 0 };
            }
        const balanceAfterLoan = walletTotal(wallet, now);
            if (balanceAfterLoan + 0.0001 < cost) return { ok: false, changed: false, reason: 'insufficient', cost, balance: balanceAfterLoan, shortfall: roundPoints(cost - balanceAfterLoan), stats, max };
        const debit = deductWallet(wallet, cost, now);
            if (!debit.ok) return { ok: false, changed: false, reason: 'insufficient', cost, balance: debit.balance, shortfall: roundPoints(cost - debit.balance), stats, max };
        const treasury = bankWallet(bank, bank.treasuryEmail);
            debit.used.forEach(part => {
                if (part.type === 'timed') creditTimed(treasury, part.amount, part.expiresAt, 'quiz_purchase', now);
                else creditPermanent(treasury, part.amount);
            });
            setPurchaseStats(bank, email, payload.deviceId, key, today, stats);
            addLedger(bank, { type: 'purchase', userEmail: email, quizCode: code, purchaseKind: kind, amount: cost, parts: debit.used, basePrice: base, overLimit: cost > base, deviceId: String(payload.deviceId || ''), loanAmount: borrowed }, now);
            return { ok: true, changed: true, cost, balance: walletTotal(wallet, now), borrowed, stats, max, capType };
        }
        if (action === 'transfer') {
        const toEmail = String(payload.toEmail || '').trim();
        const amount = roundPoints(Number(payload.amount) || 0);
            if (!email || !toEmail || pointsBankKey(email) === pointsBankKey(toEmail)) return { ok: false, reason: 'invalid_recipient' };
            if (amount <= 0) return { ok: false, reason: 'invalid_amount' };
            settleDueLoans(bank, toEmail, now);
        const sender = bankWallet(bank, email);
        const receiver = bankWallet(bank, toEmail);
        const debit = deductWallet(sender, amount, now);
            if (!debit.ok) return { ok: false, reason: 'insufficient', balance: debit.balance, shortfall: roundPoints(amount - debit.balance) };
            debit.used.forEach(part => {
                if (part.type === 'timed') creditTimed(receiver, part.amount, part.expiresAt, `transfer:${email}`, now);
                else creditPermanent(receiver, part.amount);
            });
        const timedTransferred = roundPoints(debit.used.filter(part => part.type === 'timed').reduce((sum, part) => sum + part.amount, 0));
            if (timedTransferred > 0) autoRepayFromTimed(bank, toEmail, timedTransferred, now, '收到轉帳限時積分後自動還款');
            settleDueLoans(bank, toEmail, now);
            addLedger(bank, { type: 'transfer', fromEmail: email, toEmail, amount, parts: debit.used }, now);
            return { ok: true, changed: true, amount, balance: walletTotal(sender, now) };
        }
        if (action === 'loan') {
            if (payload.actorRole === 'admin') return { ok: false, reason: 'admin_loan_not_needed' };
        const result = createBankLoan(bank, email, payload.amount, now, '使用者申請積分銀行急難救助');
            if (!result.ok) return { ok: false, reason: result.reason, loanLimit: result.limit || 0, principalOutstanding: result.principalOutstanding || 0 };
            return { ok: true, changed: true, loan: result.loan, balance: walletTotal(bankWallet(bank, email), now) };
        }
        if (action === 'adminGrant') {
            if (payload.actorRole !== 'admin') return { ok: false, reason: 'not_admin' };
        const recipients = Array.from(new Set((payload.recipients || []).map(value => String(value || '').trim()).filter(Boolean)));
        const amount = roundPoints(Number(payload.amount) || 0);
        const type = payload.pointType === 'timed' ? 'timed' : 'permanent';
        const expiry = Number(payload.expiresAt) || null;
            if (!recipients.length || amount <= 0 || (type === 'timed' && (!expiry || expiry <= now))) return { ok: false, reason: 'invalid_grant' };
            recipients.forEach(recipient => {
                settleDueLoans(bank, recipient, now);
            const wallet = bankWallet(bank, recipient);
                if (type === 'timed') {
                    creditTimed(wallet, amount, expiry, `admin_grant:${payload.actorEmail}`, now);
                    autoRepayFromTimed(bank, recipient, amount, now, '收到管理員限時積分後自動還款');
                } else creditPermanent(wallet, amount);
                settleDueLoans(bank, recipient, now);
                addLedger(bank, { type: 'grant', actorEmail: String(payload.actorEmail || ''), userEmail: recipient, pointType: type, amount, expiresAt: expiry, reason: String(payload.reason || '').trim() }, now);
            });
            return { ok: true, changed: true, recipients: recipients.length };
        }
        if (action === 'adminDeduct') {
            if (payload.actorRole !== 'admin') return { ok: false, reason: 'not_admin' };
        const targetEmail = String(payload.targetEmail || '').trim();
        const amount = roundPoints(Number(payload.amount) || 0);
        const wallet = bankWallet(bank, targetEmail);
            if (!targetEmail || amount <= 0) return { ok: false, reason: 'invalid_amount' };
        const policy = payload.pointType === 'permanent' ? 'permanent-only' : payload.pointType === 'timed' ? 'timed-only' : 'timed-first';
        const debit = deductWallet(wallet, amount, now, policy);
            if (!debit.ok) return { ok: false, reason: 'insufficient', balance: debit.balance };
            addLedger(bank, { type: 'admin_deduct', actorEmail: String(payload.actorEmail || ''), userEmail: targetEmail, amount, parts: debit.used, reason: String(payload.reason || '').trim() }, now);
            return { ok: true, changed: true, balance: walletTotal(wallet, now) };
        }
        if (action === 'adminTreasuryDisburse') {
            if (payload.actorRole !== 'admin') return { ok: false, reason: 'not_admin' };
        const targetEmail = String(payload.targetEmail || '').trim();
        const amount = roundPoints(Number(payload.amount) || 0);
        const reason = String(payload.reason || '').trim();
            if (!bank.treasuryEmail) return { ok: false, reason: 'treasury_not_configured' };
            if (!targetEmail || pointsBankKey(targetEmail) === pointsBankKey(bank.treasuryEmail)) return { ok: false, reason: 'invalid_recipient' };
            if (amount <= 0) return { ok: false, reason: 'invalid_amount' };
            if (!reason) return { ok: false, reason: 'invalid_reason' };
        const source = bankWallet(bank, bank.treasuryEmail);
        const policy = payload.pointType === 'permanent' ? 'permanent-only' : payload.pointType === 'timed' ? 'timed-only' : 'timed-first';
        const sourceBalances = walletBalances(source, now);
        const available = policy === 'permanent-only' ? sourceBalances.permanent : policy === 'timed-only' ? sourceBalances.timed : sourceBalances.permanent + sourceBalances.timed;
            if (roundPoints(available) < amount) return { ok: false, reason: 'insufficient', balance: roundPoints(available), shortfall: roundPoints(amount - available) };
        const debit = deductWallet(source, amount, now, policy);
            if (!debit.ok) return { ok: false, reason: 'insufficient', balance: roundPoints(available), shortfall: roundPoints(amount - available) };
        const receiver = bankWallet(bank, targetEmail);
            debit.used.forEach(part => {
                if (part.type === 'timed') creditTimed(receiver, part.amount, part.expiresAt, `treasury_disbursement:${bank.treasuryEmail}`, now);
                else creditPermanent(receiver, part.amount);
            });
        const timedTransferred = roundPoints(debit.used.filter(part => part.type === 'timed').reduce((sum, part) => sum + part.amount, 0));
            if (timedTransferred > 0) autoRepayFromTimed(bank, targetEmail, timedTransferred, now, '收到銀行調度限時積分後自動還款');
            settleDueLoans(bank, targetEmail, now);
            addLedger(bank, { type: 'treasury_disbursement', actorEmail: String(payload.actorEmail || ''), fromEmail: bank.treasuryEmail, toEmail: targetEmail, amount, parts: debit.used, reason }, now);
            return { ok: true, changed: true, amount, balance: walletTotal(source, now), recipientBalance: walletTotal(receiver, now) };
        }
        if (action === 'adminTreasuryAdjust') {
            if (payload.actorRole !== 'admin') return { ok: false, reason: 'not_admin' };
        const actorEmail = String(payload.actorEmail || '').trim();
        const direction = payload.direction === 'increase' || payload.direction === 'decrease' ? payload.direction : '';
        const pointType = payload.pointType === 'timed' || payload.pointType === 'permanent' ? payload.pointType : '';
        const amount = roundPoints(Number(payload.amount));
        const reason = String(payload.reason || '').trim();
            if (!actorEmail || !direction || !pointType) return { ok: false, reason: 'invalid_treasury_adjustment' };
            if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'invalid_amount' };
            if (!reason) return { ok: false, reason: 'invalid_reason' };
        const expiresAt = direction === 'increase' && pointType === 'timed' ? Number(payload.expiresAt) : null;
            if (direction === 'increase' && pointType === 'timed' && (!Number.isFinite(expiresAt) || expiresAt <= now)) return { ok: false, reason: 'invalid_grant' };
        const treasury = bankWallet(bank, bank.treasuryEmail);
            let parts;
            if (direction === 'increase') {
                if (pointType === 'timed') {
                    creditTimed(treasury, amount, expiresAt, `admin_treasury_adjustment:${actorEmail}`, now);
                    parts = [{ type: 'timed', amount, expiresAt }];
                } else {
                    creditPermanent(treasury, amount);
                    parts = [{ type: 'permanent', amount, expiresAt: null }];
                }
            } else {
            const balances = walletBalances(treasury, now);
            const policy = pointType === 'timed' ? 'timed-only' : 'permanent-only';
            const available = pointType === 'timed' ? balances.timed : balances.permanent;
            const debit = deductWallet(treasury, amount, now, policy);
                if (!debit.ok) return { ok: false, reason: 'insufficient', balance: available, shortfall: roundPoints(amount - available) };
                parts = debit.used;
            }
            addLedger(bank, { type: 'treasury_adjustment', direction, actorEmail, treasuryEmail: bank.treasuryEmail, pointType, amount, expiresAt, parts, reason }, now);
            return { ok: true, changed: true, direction, amount, balance: walletTotal(treasury, now) };
        }
        if (action === 'setLoanLimit') {
            if (payload.actorRole !== 'admin') return { ok: false, reason: 'not_admin' };
        const targetEmail = String(payload.targetEmail || '').trim();
        const limit = roundPoints(Math.max(0, Number(payload.limit) || 0));
            if (!targetEmail) return { ok: false, reason: 'missing_user' };
            bank.loanLimits[pointsBankKey(targetEmail)] = limit;
            addLedger(bank, { type: 'loan_limit', actorEmail: String(payload.actorEmail || ''), userEmail: targetEmail, amount: limit, reason: String(payload.reason || '').trim() }, now);
            return { ok: true, changed: true, limit };
        }
        return { ok: false, reason: 'unknown_action' };
    };

const doPointsAction = (bank, action, payload = {}, now) => {
    const needsReceipt = action === 'transfer' || (action === 'buy' && payload.actorRole !== 'admin');
    if (!needsReceipt) return doPointsActionInternal(bank, action, payload, now);
    const requestId = String(payload.requestId || '').trim();
    if (!/^[A-Za-z0-9_-]{12,80}$/.test(requestId)) return { ok: false, reason: 'invalid_request_id' };
    bank.operationReceipts ||= {};
    const email = String(payload.email || '').trim();
    const key = `${pointsBankKey(email)}_${action}_${requestId}`;
    const previous = bank.operationReceipts[key];
    if (previous?.result) return { ...previous.result, changed: false, replayed: true };
    const result = doPointsActionInternal(bank, action, payload, now);
    if (result.ok && result.changed) bank.operationReceipts[key] = { requestId, action, email, at: now, result: { ...result } };
    return result;
};


const pointsBankCore = { POINTS_BANK_DEFAULT, cleanPointsBank, pointsBankKey, roundPoints, bankWallet, walletBalances, deductWallet, settleDueLoans, creditPermanent, addLedger, doPointsAction };
if (typeof module !== 'undefined' && module.exports) module.exports = pointsBankCore;
if (typeof globalThis !== 'undefined') globalThis.PointsBankCore = pointsBankCore;

})();
