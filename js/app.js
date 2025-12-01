(function() {
    'use strict';

    // ===== 常量配置 =====
    const STORAGE_KEY = 'period_records_v2';
    const DEFAULT_CYCLE = 28;
    const DEFAULT_PERIOD = 7;

    // 周期阶段配置
    const PHASES = {
        MENSTRUAL: {
            name: '月经期',
            emoji: '🩸',
            className: 'menstrual',
            hint: '注意保暖，多喝热水，避免剧烈运动'
        },
        FOLLICULAR: {
            name: '卵泡期',
            emoji: '🌱',
            className: 'follicular',
            hint: '身体状态开始恢复，适合运动和学习新事物'
        },
        OVULATION: {
            name: '排卵期',
            emoji: '🥚',
            className: 'ovulation',
            hint: '这几天是易孕期，请注意采取措施'
        },
        LUTEAL: {
            name: '黄体期',
            emoji: '🌙',
            className: 'luteal',
            hint: '可能出现情绪波动，注意休息和放松'
        }
    };

    // ===== 工具函数 =====
    const utils = {
        formatDate(date) {
            const d = new Date(date);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        },

        formatDisplayDate(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            return `${d.getMonth() + 1}月${d.getDate()}日`;
        },

        // 计算从 date1 到 date2 经过了多少天（date2 - date1）
        daysBetween(date1, date2) {
            const d1 = new Date(date1);
            const d2 = new Date(date2);
            d1.setHours(0, 0, 0, 0);
            d2.setHours(0, 0, 0, 0);
            return Math.floor((d2 - d1) / (1000 * 60 * 60 * 24));
        },

        addDays(date, days) {
            const d = new Date(date);
            d.setDate(d.getDate() + days);
            return d;
        },

        getToday() {
            return this.formatDate(new Date());
        },

        isValidDateRange(startDate, endDate) {
            if (!startDate) return false;
            if (!endDate) return true;
            return new Date(endDate) >= new Date(startDate);
        }
    };

    // ===== 数据存储 =====
    const storage = {
        getRecords() {
            try {
                const data = localStorage.getItem(STORAGE_KEY);
                return data ? JSON.parse(data) : [];
            } catch (e) {
                console.error('读取数据失败:', e);
                return [];
            }
        },

        saveRecords(records) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
            } catch (e) {
                console.error('保存数据失败:', e);
            }
        },

        addRecord(record) {
            const records = this.getRecords();
            const newRecord = {
                id: Date.now().toString(),
                startDate: record.startDate,
                endDate: record.endDate || null,
                notes: record.notes || '',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            records.push(newRecord);
            this.saveRecords(records);
            return records;
        },

        updateRecord(id, updates) {
            const records = this.getRecords();
            const index = records.findIndex(r => r.id === id);
            if (index !== -1) {
                records[index] = {
                    ...records[index],
                    ...updates,
                    updatedAt: new Date().toISOString()
                };
                this.saveRecords(records);
            }
            return records;
        },

        deleteRecord(id) {
            const records = this.getRecords().filter(r => r.id !== id);
            this.saveRecords(records);
            return records;
        },

        getRecordById(id) {
            return this.getRecords().find(r => r.id === id);
        }
    };

    // ===== 周期计算 =====
    const calculator = {
        // 按开始日期升序排列
        getSortedRecords(records) {
            return [...records]
                .filter(r => r.startDate)
                .sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
        },

        // 计算历史平均值
        calculateAverages(records) {
            const sorted = this.getSortedRecords(records);
            
            if (sorted.length < 1) {
                return { 
                    avgCycle: DEFAULT_CYCLE, 
                    avgPeriod: DEFAULT_PERIOD,
                    isDefault: true
                };
            }

            // 计算平均周期（需要至少2条记录）
            let avgCycle = DEFAULT_CYCLE;
            if (sorted.length >= 2) {
                const cycleLengths = [];
                for (let i = 1; i < sorted.length; i++) {
                    const days = utils.daysBetween(sorted[i-1].startDate, sorted[i].startDate);
                    if (days >= 21 && days <= 45) {
                        cycleLengths.push(days);
                    }
                }
                if (cycleLengths.length > 0) {
                    avgCycle = Math.round(cycleLengths.reduce((a, b) => a + b, 0) / cycleLengths.length);
                }
            }

            // 计算平均经期
            const periodLengths = sorted
                .filter(r => r.endDate)
                .map(r => utils.daysBetween(r.startDate, r.endDate) + 1)
                .filter(d => d >= 2 && d <= 15);

            const avgPeriod = periodLengths.length 
                ? Math.round(periodLengths.reduce((a, b) => a + b, 0) / periodLengths.length) 
                : DEFAULT_PERIOD;

            return {
                avgCycle,
                avgPeriod,
                isDefault: sorted.length < 2
            };
        },

        // 获取最近一次月经记录
        getLastPeriod(records) {
            const sorted = [...records]
                .filter(r => r.startDate)
                .sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
            return sorted[0] || null;
        },

        // 分配剩余三个阶段的天数（余数优先给卵泡期，其次排卵期）
        distributeRemainingDays(remainingDays) {
            if (remainingDays <= 0) {
                return { follicular: 0, ovulation: 0, luteal: 0 };
            }
            
            const base = Math.floor(remainingDays / 3);
            const remainder = remainingDays % 3;
            
            return {
                follicular: base + (remainder >= 1 ? 1 : 0),
                ovulation: base + (remainder >= 2 ? 1 : 0),
                luteal: base
            };
        },

        // 根据周期内第几天，计算当前阶段
        getPhaseInfo(dayInCycle, menstrualDays, cycleLength) {
            const remaining = cycleLength - menstrualDays;
            const dist = this.distributeRemainingDays(remaining);
            
            // 各阶段结束于第几天
            const menstrualEnd = menstrualDays;
            const follicularEnd = menstrualEnd + dist.follicular;
            const ovulationEnd = follicularEnd + dist.ovulation;
            // lutealEnd = cycleLength

            if (dayInCycle <= menstrualEnd) {
                return {
                    phase: PHASES.MENSTRUAL,
                    dayInPhase: dayInCycle
                };
            } else if (dayInCycle <= follicularEnd) {
                return {
                    phase: PHASES.FOLLICULAR,
                    dayInPhase: dayInCycle - menstrualEnd
                };
            } else if (dayInCycle <= ovulationEnd) {
                return {
                    phase: PHASES.OVULATION,
                    dayInPhase: dayInCycle - follicularEnd
                };
            } else {
                return {
                    phase: PHASES.LUTEAL,
                    dayInPhase: dayInCycle - ovulationEnd
                };
            }
        },

        // 计算当前状态（用于状态卡片显示）
        calculateCurrentPhase(lastPeriod, avgCycle, avgPeriod) {
            if (!lastPeriod) return null;

            const today = utils.getToday();
            const startDate = lastPeriod.startDate;
            
            // 从月经开始到今天经过了多少天
            const daysPassed = utils.daysBetween(startDate, today);
            
            if (daysPassed < 0) return null;

            // 周期内的第几天（第1天开始）
            const dayInCycle = (daysPassed % avgCycle) + 1;
            
            // 当前在第几个周期（从0开始）
            const cycleIndex = Math.floor(daysPassed / avgCycle);

            // 确定本周期的月经期天数
            let menstrualDays;
            if (cycleIndex === 0) {
                // 第一个周期（当前周期）
                if (lastPeriod.endDate) {
                    // 有结束日期，用实际天数
                    menstrualDays = utils.daysBetween(lastPeriod.startDate, lastPeriod.endDate) + 1;
                } else {
                    // 没有结束日期，月经还在进行中
                    // 直接返回月经期状态
                    const currentMenstrualDay = daysPassed + 1;
                    return {
                        phase: PHASES.MENSTRUAL,
                        dayInCycle: currentMenstrualDay,
                        dayInPhase: currentMenstrualDay,
                        daysUntilPeriod: avgCycle - currentMenstrualDay + 1,
                        nextPeriodDate: utils.formatDate(utils.addDays(startDate, avgCycle)),
                        isInPeriod: true
                    };
                }
            } else {
                // 后续周期，用平均经期
                menstrualDays = avgPeriod;
            }

            // 计算阶段
            const phaseInfo = this.getPhaseInfo(dayInCycle, menstrualDays, avgCycle);
            
            return {
                phase: phaseInfo.phase,
                dayInCycle: dayInCycle,
                dayInPhase: phaseInfo.dayInPhase,
                daysUntilPeriod: avgCycle - dayInCycle + 1,
                nextPeriodDate: utils.formatDate(utils.addDays(startDate, avgCycle * (cycleIndex + 1))),
                isInPeriod: false
            };
        },

        // 获取某个日期的阶段（用于日历显示）
        getPhaseForDate(dateStr, records, avgCycle, avgPeriod) {
            if (records.length === 0) return null;

            const sorted = this.getSortedRecords(records);
            const targetDate = dateStr;

            // 1. 首先检查是否在某条记录的实际月经期内
            for (const record of sorted) {
                if (record.endDate) {
                    // 有结束日期
                    if (targetDate >= record.startDate && targetDate <= record.endDate) {
                        return 'menstrual';
                    }
                } else {
                    // 没有结束日期（进行中），用平均经期估算
                    const estimatedEnd = utils.formatDate(utils.addDays(record.startDate, avgPeriod - 1));
                    const today = utils.getToday();
                    // 进行中的月经期到今天为止
                    const effectiveEnd = targetDate <= today ? today : estimatedEnd;
                    if (targetDate >= record.startDate && targetDate <= effectiveEnd && targetDate <= today) {
                        return 'menstrual';
                    }
                }
            }

            // 2. 找到最近的一条记录，基于它来预测
            const lastRecord = sorted[sorted.length - 1];
            const daysPassed = utils.daysBetween(lastRecord.startDate, targetDate);
            
            if (daysPassed < 0) return null;

            const cycleIndex = Math.floor(daysPassed / avgCycle);
            const dayInCycle = (daysPassed % avgCycle) + 1;

            // 确定月经期天数
            let menstrualDays;
            if (cycleIndex === 0 && lastRecord.endDate) {
                menstrualDays = utils.daysBetween(lastRecord.startDate, lastRecord.endDate) + 1;
            } else {
                menstrualDays = avgPeriod;
            }

            const phaseInfo = this.getPhaseInfo(dayInCycle, menstrualDays, avgCycle);
            return phaseInfo.phase.className;
        }
    };

    // ===== UI 渲染 =====
    const ui = {
        elements: {},

        init() {
            this.elements = {
                statusCard: document.getElementById('statusCard'),
                phaseBadge: document.getElementById('phaseBadge'),
                statusDay: document.getElementById('statusDay'),
                statusCountdown: document.getElementById('statusCountdown'),
                statusHint: document.getElementById('statusHint'),
                cycleInfo: document.getElementById('cycleInfo'),
                
                btnStartPeriod: document.getElementById('btnStartPeriod'),
                btnEndPeriod: document.getElementById('btnEndPeriod'),
                
                calendar: document.getElementById('calendar'),
                currentMonth: document.getElementById('currentMonth'),
                prevMonth: document.getElementById('prevMonth'),
                nextMonth: document.getElementById('nextMonth'),
                
                historyList: document.getElementById('historyList'),
                
                modal: document.getElementById('modal'),
                modalTitle: document.getElementById('modalTitle'),
                modalOverlay: document.getElementById('modalOverlay'),
                modalClose: document.getElementById('modalClose'),
                inputStartDate: document.getElementById('inputStartDate'),
                inputEndDate: document.getElementById('inputEndDate'),
                inputNotes: document.getElementById('inputNotes'),
                btnCancel: document.getElementById('btnCancel'),
                btnConfirm: document.getElementById('btnConfirm'),
                
                toast: document.getElementById('toast')
            };
        },

        updateStatus(records) {
            const stats = calculator.calculateAverages(records);
            const lastPeriod = calculator.getLastPeriod(records);
            const phaseInfo = calculator.calculateCurrentPhase(lastPeriod, stats.avgCycle, stats.avgPeriod);

            if (!phaseInfo || !lastPeriod) {
                this.elements.phaseBadge.innerHTML = `
                    <span class="phase-emoji">📝</span>
                    <span class="phase-name">暂无数据</span>
                `;
                this.elements.statusDay.textContent = '请先记录月经周期';
                this.elements.statusCountdown.textContent = '';
                this.elements.statusHint.innerHTML = `
                    <span class="hint-icon">💡</span>
                    <span class="hint-text">点击下方按钮开始记录，建议至少录入2次数据以便计算周期</span>
                `;
                this.elements.cycleInfo.textContent = '';
                this.elements.btnEndPeriod.style.display = 'none';
                return;
            }

            const { phase, dayInPhase, daysUntilPeriod, nextPeriodDate, isInPeriod } = phaseInfo;

            this.elements.phaseBadge.innerHTML = `
                <span class="phase-emoji">${phase.emoji}</span>
                <span class="phase-name">${phase.name}</span>
            `;

            this.elements.statusDay.textContent = `${phase.name}第 ${dayInPhase} 天`;
            
            if (isInPeriod) {
                this.elements.statusCountdown.textContent = '当前月经进行中';
            } else if (phase === PHASES.MENSTRUAL) {
                this.elements.statusCountdown.textContent = `距离下次月经还有 ${daysUntilPeriod} 天`;
            } else {
                this.elements.statusCountdown.textContent = `距离下次月经还有 ${daysUntilPeriod} 天`;
            }

            this.elements.statusHint.innerHTML = `
                <span class="hint-icon">💡</span>
                <span class="hint-text">${phase.hint}</span>
            `;

            const statsText = stats.isDefault 
                ? `使用默认值（数据不足）· 预计下次 ${utils.formatDisplayDate(nextPeriodDate)}`
                : `平均周期 ${stats.avgCycle} 天 · 预计下次 ${utils.formatDisplayDate(nextPeriodDate)}`;
            
            this.elements.cycleInfo.innerHTML = statsText;

            this.elements.btnEndPeriod.style.display = isInPeriod ? 'flex' : 'none';
        },

        renderCalendar(year, month, records) {
            const stats = calculator.calculateAverages(records);

            this.elements.currentMonth.textContent = `${year}年${month + 1}月`;

            const firstDay = new Date(year, month, 1);
            const lastDay = new Date(year, month + 1, 0);
            const startWeekDay = firstDay.getDay();
            const totalDays = lastDay.getDate();
            const today = utils.getToday();

            const weekDays = ['日', '一', '二', '三', '四', '五', '六'];
            let html = weekDays.map(d => `<div class="calendar-day header">${d}</div>`).join('');

            const prevMonthLastDay = new Date(year, month, 0).getDate();
            for (let i = startWeekDay - 1; i >= 0; i--) {
                html += `<div class="calendar-day other-month">${prevMonthLastDay - i}</div>`;
            }

            for (let day = 1; day <= totalDays; day++) {
                const dateStr = utils.formatDate(new Date(year, month, day));
                const isToday = dateStr === today;
                const isFuture = dateStr > today;

                const phase = calculator.getPhaseForDate(dateStr, records, stats.avgCycle, stats.avgPeriod);

                let classes = ['calendar-day'];
                if (isToday) classes.push('today');
                
                if (phase) {
                    classes.push(phase);
                    if (isFuture) {
                        classes.push('predicted');
                    }
                }

                html += `<div class="${classes.join(' ')}" data-date="${dateStr}">${day}</div>`;
            }

            const remainingDays = 42 - (startWeekDay + totalDays);
            for (let i = 1; i <= remainingDays; i++) {
                html += `<div class="calendar-day other-month">${i}</div>`;
            }

            this.elements.calendar.innerHTML = html;
        },

        renderHistory(records) {
            if (records.length === 0) {
                this.elements.historyList.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-icon">📋</div>
                        <div class="empty-text">暂无记录<br>点击"月经来了"开始记录</div>
                    </div>
                `;
                return;
            }

            const sorted = [...records].sort((a, b) => 
                new Date(b.startDate) - new Date(a.startDate)
            );

            let html = sorted.map((record, index) => {
                const startDisplay = utils.formatDisplayDate(record.startDate);
                const endDisplay = record.endDate 
                    ? utils.formatDisplayDate(record.endDate) 
                    : '进行中';
                
                const periodDays = record.endDate 
                    ? utils.daysBetween(record.startDate, record.endDate) + 1 
                    : '-';
                
                let cycleDays = '-';
                if (index < sorted.length - 1) {
                    cycleDays = utils.daysBetween(sorted[index + 1].startDate, record.startDate);
                }

                const statusClass = record.endDate ? 'completed' : 'ongoing';
                const statusText = record.endDate ? '已完成' : '进行中';

                return `
                    <div class="history-item" data-id="${record.id}">
                        <div class="history-info">
                            <div class="history-date">
                                ${startDisplay}
                                <span class="record-status ${statusClass}">${statusText}</span>
                            </div>
                            <div class="history-range">至 ${endDisplay}${record.notes ? ' · ' + record.notes : ''}</div>
                        </div>
                        <div class="history-stats">
                            <div class="history-cycle">周期 ${cycleDays} 天</div>
                            <div class="history-period">经期 ${periodDays} 天</div>
                        </div>
                        <div class="history-actions">
                            <button class="edit-btn" data-id="${record.id}" title="编辑">✏️</button>
                            <button class="delete-btn" data-id="${record.id}" title="删除">🗑️</button>
                        </div>
                    </div>
                `;
            }).join('');

            this.elements.historyList.innerHTML = html;

            this.elements.historyList.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = e.currentTarget.dataset.id;
                    app.editRecord(id);
                });
            });

            this.elements.historyList.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = e.currentTarget.dataset.id;
                    if (confirm('确定要删除这条记录吗？')) {
                        app.deleteRecord(id);
                    }
                });
            });
        },

        showModal(options = {}) {
            const {
                title = '记录月经',
                startDate = utils.getToday(),
                endDate = '',
                notes = '',
                mode = 'add',
                recordId = null
            } = options;

            this.elements.modalTitle.textContent = title;
            this.elements.inputStartDate.value = startDate;
            this.elements.inputEndDate.value = endDate;
            this.elements.inputNotes.value = notes;
            
            this.elements.modal.dataset.mode = mode;
            this.elements.modal.dataset.recordId = recordId || '';
            
            this.elements.modal.classList.add('active');
        },

        hideModal() {
            this.elements.modal.classList.remove('active');
            this.elements.modal.dataset.mode = '';
            this.elements.modal.dataset.recordId = '';
        },

        getModalData() {
            return {
                startDate: this.elements.inputStartDate.value,
                endDate: this.elements.inputEndDate.value,
                notes: this.elements.inputNotes.value.trim(),
                mode: this.elements.modal.dataset.mode,
                recordId: this.elements.modal.dataset.recordId
            };
        },

        showToast(message, duration = 2000) {
            this.elements.toast.textContent = message;
            this.elements.toast.classList.add('show');
            setTimeout(() => {
                this.elements.toast.classList.remove('show');
            }, duration);
        }
    };

    // ===== 应用主逻辑 =====
    const app = {
        currentYear: new Date().getFullYear(),
        currentMonth: new Date().getMonth(),

        init() {
            ui.init();
            this.bindEvents();
            this.refresh();
            this.registerSW();
        },

        bindEvents() {
            ui.elements.btnStartPeriod.addEventListener('click', () => {
                ui.showModal({
                    title: '记录月经',
                    mode: 'start'
                });
            });

            ui.elements.btnEndPeriod.addEventListener('click', () => {
                const lastPeriod = calculator.getLastPeriod(storage.getRecords());
                if (lastPeriod && !lastPeriod.endDate) {
                    ui.showModal({
                        title: '记录月经结束',
                        startDate: lastPeriod.startDate,
                        endDate: utils.getToday(),
                        mode: 'end',
                        recordId: lastPeriod.id
                    });
                }
            });

            ui.elements.modalOverlay.addEventListener('click', () => ui.hideModal());
            ui.elements.modalClose.addEventListener('click', () => ui.hideModal());
            ui.elements.btnCancel.addEventListener('click', () => ui.hideModal());

            ui.elements.btnConfirm.addEventListener('click', () => {
                this.handleModalConfirm();
            });

            ui.elements.inputEndDate.addEventListener('change', () => {
                const startDate = ui.elements.inputStartDate.value;
                const endDate = ui.elements.inputEndDate.value;
                
                if (endDate && startDate && new Date(endDate) < new Date(startDate)) {
                    ui.showToast('结束日期不能早于开始日期');
                    ui.elements.inputEndDate.value = '';
                }
            });

            ui.elements.prevMonth.addEventListener('click', () => {
                this.currentMonth--;
                if (this.currentMonth < 0) {
                    this.currentMonth = 11;
                    this.currentYear--;
                }
                ui.renderCalendar(this.currentYear, this.currentMonth, storage.getRecords());
            });

            ui.elements.nextMonth.addEventListener('click', () => {
                this.currentMonth++;
                if (this.currentMonth > 11) {
                    this.currentMonth = 0;
                    this.currentYear++;
                }
                ui.renderCalendar(this.currentYear, this.currentMonth, storage.getRecords());
            });
        },

        handleModalConfirm() {
            const data = ui.getModalData();
            
            if (!data.startDate) {
                ui.showToast('请选择开始日期');
                return;
            }

            if (data.endDate && !utils.isValidDateRange(data.startDate, data.endDate)) {
                ui.showToast('结束日期不能早于开始日期');
                return;
            }

            switch (data.mode) {
                case 'start':
                    storage.addRecord({
                        startDate: data.startDate,
                        endDate: data.endDate || null,
                        notes: data.notes
                    });
                    ui.showToast('已记录 ✓');
                    break;

                case 'end':
                    if (data.recordId) {
                        storage.updateRecord(data.recordId, {
                            endDate: data.endDate || utils.getToday()
                        });
                        ui.showToast('已记录结束 ✓');
                    }
                    break;

                case 'edit':
                    if (data.recordId) {
                        storage.updateRecord(data.recordId, {
                            startDate: data.startDate,
                            endDate: data.endDate || null,
                            notes: data.notes
                        });
                        ui.showToast('已更新 ✓');
                    }
                    break;
            }

            ui.hideModal();
            this.refresh();
        },

        editRecord(id) {
            const record = storage.getRecordById(id);
            if (record) {
                ui.showModal({
                    title: '编辑记录',
                    startDate: record.startDate,
                    endDate: record.endDate || '',
                    notes: record.notes || '',
                    mode: 'edit',
                    recordId: id
                });
            }
        },

        deleteRecord(id) {
            storage.deleteRecord(id);
            ui.showToast('已删除');
            this.refresh();
        },

        refresh() {
            const records = storage.getRecords();
            ui.updateStatus(records);
            ui.renderCalendar(this.currentYear, this.currentMonth, records);
            ui.renderHistory(records);
        },

        registerSW() {
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('./sw.js')
                    .then(reg => console.log('SW registered'))
                    .catch(err => console.log('SW registration failed:', err));
            }
        }
    };

    document.addEventListener('DOMContentLoaded', () => app.init());

})();