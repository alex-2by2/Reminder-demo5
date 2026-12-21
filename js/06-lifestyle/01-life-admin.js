// Medicine tracker, vehicle log/reminders, shopping list, travel/trips, attendance, life events, subscriptions.
// Split from the original monolithic js/ files for maintainability — see CHANGELOG.md § "Project split".

    // MEDICINE
    function getMeds(){const stored=safeStorage('medicines',[]);return Array.isArray(stored)?stored.filter(item=>item&&typeof item==='object'):[]}
    function saveMeds(data){localStorage.setItem('medicines',JSON.stringify(data));syncToCloud()}
    function openMedicineModal(){renderMedicineList();openModal('medicineModal')}
    function addMedicine(){
        const nameInput = document.getElementById('medNameInput');
        const doseInput = document.getElementById('medDoseInput');
        const timeInput = document.getElementById('medTimeInput');
        const timeInput2 = document.getElementById('medTimeInput2');
        const freqInput = document.getElementById('medFreqInput');
        const qtyInput = document.getElementById('medQtyInput');
        const refillAtInput = document.getElementById('medRefillAtInput');
        if(!nameInput || !doseInput || !timeInput || !freqInput) return showToast('Medicine form unavailable.', 'error');
        const name = nameInput.value.trim();
        const dose = doseInput.value.trim();
        // MEDICINE SCHEDULE UPGRADE: `times` (array) replaces the old single `time`
        // string — supports the common twice-daily pattern. `time` is still saved
        // (first entry) so anything reading the old field keeps working.
        const times = [timeInput.value, timeInput2 ? timeInput2.value : ''].filter(Boolean);
        const freq = freqInput.value;
        const quantity = qtyInput && qtyInput.value !== '' ? safeNum(qtyInput.value) : null;
        const refillAt = refillAtInput && refillAtInput.value !== '' ? safeNum(refillAtInput.value) : null;
        if(!name) return showToast('Enter medicine name!','error');
        const meds = getMeds();
        meds.unshift({id:Date.now(),name,dose,time:times[0]||'',times,freq,takenDate:null,quantity,refillAt});
        saveMeds(meds);
        renderMedicineList();
        nameInput.value = '';
        doseInput.value = '';
        if(qtyInput) qtyInput.value = '';
        if(refillAtInput) refillAtInput.value = '';
        if(times.length){
            let rems = safeStorage('reminders', []);
            times.forEach((t, i) => {
                rems.push({id:Date.now()+i,task:`💊 Take ${name}`,notes:dose||'',time:`${getTodayStr()}T${t}`,priority:'high',repeat:'daily',status:'pending',notified:false,pinned:false,tags:'medicine',preAlarm:0,category:{name:'Health',icon:'💊'}});
            });
            localStorage.setItem('reminders',JSON.stringify(rems));
            loadReminders();
        }
        showToast(times.length > 1 ? `💊 Medicine added — ${times.length} doses/day scheduled!` : '💊 Medicine added!','success')
    }
    function renderMedicineList(){
        const c=document.getElementById('medicineList');if(!c)return;
        const meds=getMeds();const ts=getTodayStr();
        c.innerHTML=meds.map(m=>{
            const medicineId=Number(m.id);
            if(!Number.isSafeInteger(medicineId)||medicineId<0)return '';
            const times = (Array.isArray(m.times) && m.times.length ? m.times : [m.time]).filter(time=>typeof time==='string'&&time);
            const lowStock = m.quantity != null && m.refillAt != null && m.quantity <= m.refillAt;
            const stockLine = m.quantity != null
                ? `<br><span style="font-size:11px; font-weight:700; color:${lowStock ? '#ff3b30' : '#8e8e93'};">${lowStock ? '⚠️ Low stock: ' : '📦 '}${sanitizeHTML(String(m.quantity))} left</span>`
                : '';
            return `<div class="med-item ${m.takenDate===ts?'med-taken':''}"><div><b style="font-size:13px">💊 ${sanitizeHTML(m.name||'')}</b><br><span style="font-size:11px;color:#8e8e93">${sanitizeHTML(m.dose||'')}${times.length?' · '+sanitizeHTML(times.join(', ')):''}·${sanitizeHTML(m.freq||'')}</span>${stockLine}</div><div style="display:flex;gap:8px;align-items:center"><button onclick="toggleMedTaken(${medicineId})" style="background:${m.takenDate===ts?'#e5e5ea':'#e5f9e9'};color:${m.takenDate===ts?'#8e8e93':'#34c759'};border:none;border-radius:8px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:12px">${m.takenDate===ts?'Taken ✅':'Take'}</button><button onclick="deleteMed(${medicineId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div></div>`;
        }).join('')||emptyStateHTML('💊', 'No medicines.')
    }
    function toggleMedTaken(id){
        const m=getMeds();const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;const x=m.find(x=>Number(x.id)===safeId);
        if(x){
            const wasTaken = x.takenDate===getTodayStr();
            x.takenDate = wasTaken ? null : getTodayStr();
            // Decrement stock on marking taken, restore it if un-marked (tapped by mistake).
            if (x.quantity != null) {
                const quantity = Number(x.quantity);
                if (!Number.isFinite(quantity) || quantity < 0) return;
                x.quantity = Math.max(0, quantity + (wasTaken ? 1 : -1));
                if (!wasTaken && x.refillAt != null && x.quantity <= x.refillAt) {
                    showToast(`⚠️ ${x.name}: only ${x.quantity} left — time to refill.`, 'error');
                }
            }
        }
        saveMeds(m);renderMedicineList()
    }
    function deleteMed(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;saveMeds(getMeds().filter(x=>Number(x.id)!==safeId));renderMedicineList()}

    // VEHICLE
    function getVehicles(){const stored=safeStorage('vehicleReminders',[]);return Array.isArray(stored)?stored.filter(item=>item&&typeof item==='object'):[]}
    function saveVehicles(d){localStorage.setItem('vehicleReminders',JSON.stringify(d));syncToCloud()}
    function openVehicleModal(){renderVehicleList();openModal('vehicleModal')}
    function addVehicleReminder(){
        const vehInput = document.getElementById('vehNameInput');
        const reminderInput = document.getElementById('vehReminderInput');
        const dueInput = document.getElementById('vehDueInput');
        const typeInput = document.getElementById('vehTypeInput');
        if(!vehInput || !reminderInput || !dueInput || !typeInput) return showToast('Vehicle form unavailable.', 'error');
        const veh = vehInput.value.trim();
        const reminder = reminderInput.value.trim();
        const due = dueInput.value;
        const type = typeInput.value;
        if(!veh||!due) return showToast('Enter vehicle & due date!','error');
        const data = getVehicles();
        data.unshift({id:Date.now(),veh,reminder,due,type});
        saveVehicles(data);
        let rems = safeStorage('reminders', []);
        rems.push({id:Date.now(),task:`🚗 ${veh}: ${reminder||type}`,notes:'',time:`${due}T09:00`,priority:'high',repeat:'none',status:'pending',notified:false,pinned:false,tags:'vehicle',preAlarm:0,category:{name:'Vehicle',icon:'🚗'}});
        localStorage.setItem('reminders',JSON.stringify(rems));
        loadReminders();
        vehInput.value = '';
        reminderInput.value = '';
        renderVehicleList();
        showToast('Vehicle reminder added!','success')
    }
    function renderVehicleList(){const c=document.getElementById('vehicleReminderList');if(!c)return;const data=getVehicles();const today=getTodayStr();c.innerHTML=data.map(v=>{const vehicleId=Number(v.id);if(!Number.isSafeInteger(vehicleId)||vehicleId<0)return '';const dl=Math.ceil((new Date(v.due)-new Date(today))/86400000);const col=dl<0?'#ff3b30':dl<=7?'#ff9500':'#34c759';return`<div class="vehicle-item" style="border-left:3px solid ${col}"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><b style="font-size:13px">${sanitizeHTML(v.type||'')} ${sanitizeHTML(v.veh||'')}</b>${v.reminder?`<br><span style="font-size:12px;color:var(--primary)">${sanitizeHTML(v.reminder)}</span>`:''}<br><span style="font-size:11px;color:#8e8e93">📅 ${sanitizeHTML(String(v.due || ''))}·${dl<0?'⚠️Overdue':dl===0?'🔴Today!':dl+'d'}</span></div><button onclick="deleteVehicle(${vehicleId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div></div>`}).join('')||emptyStateHTML('🚗', 'No vehicle reminders.')}
    function deleteVehicle(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;saveVehicles(getVehicles().filter(x=>Number(x.id)!==safeId));renderVehicleList()}

    // SHOPPING
    function getShopData(){const stored=safeStorage('shopData',{lists:{},activeList:''});if(!stored||typeof stored!=='object'||Array.isArray(stored))return {lists:{},activeList:''};const rawLists=stored.lists&&typeof stored.lists==='object'&&!Array.isArray(stored.lists)?stored.lists:{};const lists=Object.fromEntries(Object.entries(rawLists).map(([name,items])=>[name,Array.isArray(items)?items.filter(item=>item&&typeof item==='object'):[]]));return {...stored,lists,activeList:typeof stored.activeList==='string'?stored.activeList:''}}    function saveShopData(d){localStorage.setItem('shopData',JSON.stringify(d));syncToCloud()}
    function openShoppingModal(){renderShopListSelect();renderShoppingItems();openModal('shoppingModal')}
    function addShopList(){
        const nameInput = document.getElementById('shopNameInput');
        if(!nameInput) return showToast('Shop list form unavailable.', 'error');
        const name = nameInput.value.trim();
        if(!name) return showToast('Enter list name!','error');
        const d = getShopData();
        if(!d.lists[name]) d.lists[name]=[];
        d.activeList=name;
        saveShopData(d);
        nameInput.value='';
        renderShopListSelect();
        renderShoppingItems();
    }
    function renderShopListSelect(){const sel=document.getElementById('shopListSelect');if(!sel)return;const d=getShopData();sel.innerHTML=Object.keys(d.lists).map(l=>`<option value="${sanitizeHTML(l)}" ${l===d.activeList?'selected':''}>${sanitizeHTML(l)} (${d.lists[l].length})</option>`).join('')}
    function addShopItem(){
        const d=getShopData();
        const listSelect = document.getElementById('shopListSelect');
        const list = listSelect?.value||d.activeList;
        if(!list) return showToast('Create a list first!','error');
        const nameInput = document.getElementById('shopItemInput');
        const qtyInput = document.getElementById('shopQtyInput');
        if(!nameInput || !qtyInput) return showToast('Shop item form unavailable.', 'error');
        const name=nameInput.value.trim();
        const qty=qtyInput.value||1;
        if(!name) return showToast('Enter item!','error');
        if(!d.lists[list]) d.lists[list]=[];
        d.lists[list].unshift({id:Date.now(),name,qty:Number(qty),done:false});
        saveShopData(d);
        nameInput.value='';
        qtyInput.value='';
        renderShoppingItems();
    }
    function renderShoppingItems() {
        const container = document.getElementById('shoppingItems');
        const total = document.getElementById('shoppingTotal');
        if (!container) return;
        const data = getShopData();
        const listName = document.getElementById('shopListSelect')?.value || data.activeList;
        const hasList = typeof listName === 'string'
            && Object.prototype.hasOwnProperty.call(data.lists, listName)
            && Array.isArray(data.lists[listName]);
        if (!hasList) {
            container.innerHTML = '<p style="text-align:center;color:#8e8e93;font-size:13px;padding:15px">Select/create a list.</p>';
            return;
        }
        const items = data.lists[listName];
        const done = items.filter(item => item.done).length;
        if (total) total.innerText = `${done}/${items.length} items`;
        const safeListName = escInline(listName);
        container.innerHTML = items.map(item => {
            const itemId = Number(item.id);
            if (!Number.isFinite(itemId) || itemId < 0) return '';
            const quantity = Number(item.qty);
            const safeQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
            return `<div class="shop-item ${item.done ? 'done' : ''}"><input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleShopItem('${safeListName}',${itemId})" style="width:18px;height:18px;margin:0;flex-shrink:0"><span style="flex:1;font-size:13px">${sanitizeHTML(item.name || '')}</span><span style="font-size:11px;color:#8e8e93">×${safeQuantity}</span><button onclick="deleteShopItem('${safeListName}',${itemId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div>`;
        }).join('') || emptyStateHTML('📋', 'Empty list.');
    }

    function toggleShopItem(list, id) {
        const data = getShopData();
        const safeId = Number(id);
        if (!Number.isFinite(safeId) || safeId < 0 || typeof list !== 'string'
            || !Object.prototype.hasOwnProperty.call(data.lists, list) || !Array.isArray(data.lists[list])) return;
        const item = data.lists[list].find(entry => Number(entry.id) === safeId);
        if (item) item.done = !item.done;
        saveShopData(data);
        renderShoppingItems();
    }

    function deleteShopItem(list, id) {
        const data = getShopData();
        const safeId = Number(id);
        if (!Number.isFinite(safeId) || safeId < 0 || typeof list !== 'string'
            || !Object.prototype.hasOwnProperty.call(data.lists, list) || !Array.isArray(data.lists[list])) return;
        data.lists[list] = data.lists[list].filter(entry => Number(entry.id) !== safeId);
        saveShopData(data);
        renderShoppingItems();
    }

    // TRAVEL
    function getTravelData(){const stored=safeStorage('travelData',{trips:[],packing:[]});return stored&&typeof stored==='object'&&!Array.isArray(stored)?{...stored,trips:Array.isArray(stored.trips)?stored.trips.filter(item=>item&&typeof item==='object'):[],packing:Array.isArray(stored.packing)?stored.packing.filter(item=>item&&typeof item==='object'):[]}: {trips:[],packing:[]}}    function saveTravelData(d){localStorage.setItem('travelData',JSON.stringify(d));syncToCloud()}
    function openTravelModal(){setTravelTab('trips');renderTrips();openModal('travelModal')}
    function setTravelTab(tab){
        document.querySelectorAll('[id^="traveltab-"]').forEach(b=>b.classList.remove('active'));
        const tabBtn = document.getElementById('traveltab-'+tab);
        const tripsEl = document.getElementById('travelTabTrips');
        const packingEl = document.getElementById('travelTabPacking');
        if(tabBtn) tabBtn.classList.add('active');
        if(tripsEl) tripsEl.style.display = tab==='trips'?'block':'none';
        if(packingEl) packingEl.style.display = tab==='packing'?'block':'none';
        if(tab==='packing') renderPackingList();
    }
    function addTrip(){
        const nameInput = document.getElementById('tripNameInput');
        const destInput = document.getElementById('tripDestInput');
        const fromInput = document.getElementById('tripFromInput');
        const toInput = document.getElementById('tripToInput');
        if(!nameInput || !destInput || !fromInput || !toInput) return showToast('Trip form unavailable.', 'error');
        const name=nameInput.value.trim();
        const dest=destInput.value.trim();
        const from=fromInput.value;
        const to=toInput.value;
        if(!name) return showToast('Enter trip name!','error');
        const d=getTravelData();
        d.trips.unshift({id:Date.now(),name,dest,from,to});
        saveTravelData(d);
        renderTrips();
        nameInput.value='';
        destInput.value='';
        showToast('Trip added! ✈️','success')
    }
    function renderTrips(){const c=document.getElementById('tripsList');if(!c)return;const d=getTravelData();c.innerHTML=d.trips.map(t=>{const days=t.from&&t.to?Math.ceil((new Date(t.to)-new Date(t.from))/86400000)+1:null;return`<div class="trip-item"><div><b style="font-size:13px">✈️ ${sanitizeHTML(t.name||'')}</b>${t.dest?`<br><span style="font-size:11px;color:var(--primary)">📍${sanitizeHTML(t.dest)}</span>`:''}${t.from?`<br><span style="font-size:11px;color:#8e8e93">${sanitizeHTML(String(t.from||''))}→${sanitizeHTML(String(t.to||'?'))}${days?` (${days}d)`:''}</span>`:''}</div><button onclick="deleteTrip(${Number(t.id)})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div>`}).join('')||emptyStateHTML('✈️', 'No trips.')}
    function deleteTrip(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;const d=getTravelData();d.trips=d.trips.filter(x=>Number(x.id)!==safeId);saveTravelData(d);renderTrips()}
    function addPackingItem(){
        const nameInput = document.getElementById('packItemInput');
        const catInput = document.getElementById('packCatInput');
        if(!nameInput || !catInput) return showToast('Packing item form unavailable.', 'error');
        const name=nameInput.value.trim();
        const cat=catInput.value;
        if(!name) return showToast('Enter item!','error');
        const d=getTravelData();
        d.packing.unshift({id:Date.now(),name,cat,packed:false});
        saveTravelData(d);
        renderPackingList();
        nameInput.value='';
    }
    function renderPackingList(){const c=document.getElementById('packingList');if(!c)return;const d=getTravelData();const done=d.packing.filter(x=>x.packed).length;c.innerHTML=`<p style="font-size:12px;color:#8e8e93;margin:0 0 10px">✅ ${done}/${d.packing.length} packed</p>`+d.packing.map(item=>`<div class="packing-item"><input type="checkbox" ${item.packed?'checked':''} onchange="togglePackItem(${Number(item.id)})" style="width:18px;height:18px;margin:0;flex-shrink:0"><span style="flex:1;font-size:13px;${item.packed?'text-decoration:line-through;opacity:0.5':''}">${sanitizeHTML(item.name||'')}</span><span style="font-size:10px;color:#8e8e93">${sanitizeHTML(String(item.cat||'').split(' ')[0])}</span><button onclick="deletePackItem(${Number(item.id)})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:14px">✖</button></div>`).join('')||emptyStateHTML('📋', 'Empty.')}
    function togglePackItem(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;const d=getTravelData();const i=d.packing.find(x=>Number(x.id)===safeId);if(i)i.packed=!i.packed;saveTravelData(d);renderPackingList()}
    function deletePackItem(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;const d=getTravelData();d.packing=d.packing.filter(x=>Number(x.id)!==safeId);saveTravelData(d);renderPackingList()}

    // ATTENDANCE
    function getAttData(){const stored=safeStorage('attData',{subjects:[]});return stored&&typeof stored==='object'&&!Array.isArray(stored)?{...stored,subjects:Array.isArray(stored.subjects)?stored.subjects.filter(item=>item&&typeof item==='object'):[]}: {subjects:[]}}    function saveAttData(d){localStorage.setItem('attData',JSON.stringify(d));syncToCloud()}
    // Merged into the Shift Schedule modal as its "Attendance" tab — kept
    // under its original name for anyone who already pinned it before the
    // merge.
    function openAttendanceModal(){ openShiftModal(); setShiftTab('attendance'); }
    function addAttSubject(){
        const nameInput = document.getElementById('attSubjectInput');
        if(!nameInput) return showToast('Attendance form unavailable.', 'error');
        const name = nameInput.value.trim();
        if(!name) return showToast('Enter subject!','error');
        const d=getAttData();
        d.subjects.unshift({id:Date.now(),name,log:{}});
        saveAttData(d);
        renderAttSubjectList();
        nameInput.value='';
        showToast('Subject added!','success')
    }
    function renderAttSubjectList(){const c=document.getElementById('attSubjectList');if(!c)return;const d=getAttData();const ts=getTodayStr();c.innerHTML=d.subjects.map(s=>{const subjectId=Number(s.id);if(!Number.isSafeInteger(subjectId)||subjectId<0)return '';const log=s.log&&typeof s.log==='object'&&!Array.isArray(s.log)?s.log:{};const total=Object.keys(log).filter(k=>log[k]==='P'||log[k]==='A'||log[k]==='H').length;const present=Object.values(log).filter(v=>v==='P').length;const pct=total>0?Math.max(0,Math.min(100,Math.round((present/total)*100))):0;const tv=log[ts]||'';return`<div style="background:#f2f2f7;border-radius:14px;padding:12px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div><b style="font-size:14px">${sanitizeHTML(s.name||'')}</b><br><span style="font-size:11px;color:${pct>=75?'#34c759':'#ff3b30'};font-weight:700">${pct}% (${present}/${total})</span></div><button onclick="deleteAttSubject(${Number(s.id)})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px"><button onclick="markAtt(${subjectId},'${ts}','P')" class="att-day ${tv==='P'?'att-present':'att-unmarked'}">✅ P</button><button onclick="markAtt(${subjectId},'${ts}','A')" class="att-day ${tv==='A'?'att-absent':'att-unmarked'}">❌ A</button><button onclick="markAtt(${subjectId},'${ts}','H')" class="att-day ${tv==='H'?'att-holiday':'att-unmarked'}">🏖️ H</button></div><div class="project-progress-track"><div class="project-progress-fill" style="width:${pct}%;background:${pct>=75?'#34c759':'#ff3b30'}"></div></div></div>`}).join('')||emptyStateHTML('📚', 'No subjects.')}
    function markAtt(subId,dateStr,status){
        const d=getAttData();
        const safeId=Number(subId);
        if(!Number.isSafeInteger(safeId)||safeId<0||!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)||!['P','A','H'].includes(status))return;
        const s=d.subjects.find(x=>Number(x.id)===safeId);
        if(!s) return;
        s.log[dateStr]=(s.log[dateStr]===status?'':status);
        saveAttData(d);
        renderAttSubjectList();
        // IMPROVEMENT: the % was already computed and color-coded on render,
        // but nothing ever told you when a subject actually crossed below
        // the 75% line — you'd only notice by eyeballing every row. Now it
        // says so once, right when a mark pushes it under.
        const total=Object.keys(s.log).filter(k=>s.log[k]).length;
        const present=Object.values(s.log).filter(v=>v==='P').length;
        const pct=total>0?Math.round((present/total)*100):0;
        if(total>=3 && pct<75 && status){
            showToast(`⚠️ ${s.name} attendance is ${pct}% — below the usual 75% requirement.`, 'error');
        }
    }
    function deleteAttSubject(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;const d=getAttData();d.subjects=d.subjects.filter(x=>Number(x.id)!==safeId);saveAttData(d);renderAttSubjectList()}

    // LIFE EVENTS
    function getLifeEvents(){const stored=safeStorage('lifeEvents',[]);return Array.isArray(stored)?stored.filter(item=>item&&typeof item==='object'):[]}
    function saveLifeEvents(d){localStorage.setItem('lifeEvents',JSON.stringify(d));syncToCloud()}
    function openLifeEventsModal(){renderLifeEvents();openModal('lifeEventsModal')}
    function addLifeEvent(){
        const nameInput = document.getElementById('lifeEventNameInput');
        const dateInput = document.getElementById('lifeEventDateInput');
        const emojiInput = document.getElementById('lifeEventEmojiInput');
        const colorInput = document.getElementById('lifeEventColorInput');
        if(!nameInput || !dateInput || !emojiInput || !colorInput) return showToast('Life event form unavailable.', 'error');
        const name = nameInput.value.trim();
        const date = dateInput.value;
        const emoji = emojiInput.value.trim()||'⭐';
        const color = colorInput.value;
        if(!name||!date) return showToast('Enter name & date!','error');
        const events=getLifeEvents();
        events.push({id:Date.now(),name,date,emoji,color});
        events.sort((a,b)=>b.date.localeCompare(a.date));
        saveLifeEvents(events);
        nameInput.value='';
        emojiInput.value='';
        renderLifeEvents();
        showToast('Life event added! 🌟','success')
    }
    function renderLifeEvents(){const c=document.getElementById('lifeEventsContainer');if(!c)return;const events=getLifeEvents();if(!events.length){c.innerHTML=emptyStateHTML('🌟', 'No events yet. Add your milestones!');return}c.innerHTML=events.map(e=>{const eventId=Number(e.id);if(!Number.isSafeInteger(eventId)||eventId<0)return '';const eventColor=typeof e.color==='string'&&/^#[0-9a-f]{6}$/i.test(e.color)?e.color:'#5e5ce6';const dt=new Date(e.date+'T00:00:00');const da=Math.floor((new Date()-dt)/86400000);const label=da===0?'Today!':da>0?`${da} days ago`:`in ${Math.abs(da)} days`;return`<div class="life-event-item"><div class="life-event-dot" style="background:${eventColor}"></div><div style="flex:1"><div style="font-size:15px;font-weight:700">${sanitizeHTML(e.emoji||'')} ${sanitizeHTML(e.name||'')}</div><div style="font-size:11px;color:#8e8e93;margin-top:2px">📅 ${dt.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'})}·${label}</div></div><button onclick="deleteLifeEvent(${eventId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div>`}).join('')}
    function deleteLifeEvent(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;saveLifeEvents(getLifeEvents().filter(x=>Number(x.id)!==safeId));renderLifeEvents()}

    // SUBSCRIPTIONS
    function getSubs(){const stored=safeStorage('subscriptions',[]);return Array.isArray(stored)?stored.filter(item=>item&&typeof item==='object'):[]}
    function saveSubs(d){localStorage.setItem('subscriptions',JSON.stringify(d));syncToCloud()}
    function openSubModal(){renderSubSummary();renderSubList();openModal('subModal')}
    function addSubscription(){
        const nameInput = document.getElementById('subNameInput');
        const amtInput = document.getElementById('subAmtInput');
        const renewInput = document.getElementById('subRenewInput');
        const freqInput = document.getElementById('subFreqInput');
        if(!nameInput || !amtInput || !renewInput || !freqInput) return showToast('Subscription form unavailable.', 'error');
        const name = nameInput.value.trim();
        const amt = Number(amtInput.value);
        const renew = renewInput.value;
        const freq = freqInput.value;
        if(!name||!amt) return showToast('Enter name & amount!','error');
        const subs = getSubs();
        subs.unshift({id:Date.now(),name,amount:amt,renew,freq});
        saveSubs(subs);
        renderSubSummary();
        renderSubList();
        nameInput.value='';
        amtInput.value='';
        showToast('Subscription added!','success')
    }
    function renderSubSummary(){const el=document.getElementById('subSummary');if(!el)return;const subs=getSubs();const m=subs.reduce((s,x)=>s+(x.freq==='yearly'?x.amount/12:x.freq==='weekly'?x.amount*4.33:x.amount),0);el.innerHTML=`<p style="margin:0;font-size:13px;font-weight:700">Monthly:<span style="color:var(--primary)"> ₹${m.toFixed(0)}</span> &nbsp; Yearly:<span style="color:#ff3b30"> ₹${(m*12).toFixed(0)}</span></p>`}
    function renderSubList(){const c=document.getElementById('subList');if(!c)return;const subs=getSubs();const today=getTodayStr();c.innerHTML=subs.map(s=>{const subId=Number(s.id);if(!Number.isSafeInteger(subId)||subId<0)return '';const amount=Number(s.amount);const safeAmount=Number.isFinite(amount)?amount:0;const dl=s.renew?Math.ceil((new Date(s.renew)-new Date(today))/86400000):null;const col=dl!==null&&dl<=3?'#ff3b30':dl!==null&&dl<=7?'#ff9500':'#8e8e93';return`<div class="sub-item"><div><b style="font-size:13px">${sanitizeHTML(s.name||'')}</b><br><span style="font-size:11px;color:${col}">${s.renew?`Renews:${sanitizeHTML(String(s.renew))}${dl!==null?` · ${dl<0?'⚠️Overdue':dl+'d'}`:''}`:'No date'}</span></div><div style="display:flex;align-items:center;gap:8px"><span style="font-weight:700;font-size:13px">₹${safeAmount}/${s.freq==='monthly'?'mo':s.freq==='yearly'?'yr':'wk'}</span><button onclick="deleteSub(${subId})" style="background:none;border:none;color:#ff3b30;cursor:pointer;font-size:15px">✖</button></div></div>`}).join('')||emptyStateHTML('💳', 'No subscriptions.')}
    function deleteSub(id){const safeId=Number(id);if(!Number.isSafeInteger(safeId)||safeId<0)return;saveSubs(getSubs().filter(x=>Number(x.id)!==safeId));renderSubSummary();renderSubList()}

    // SECRET SPACE
    function openSecretModal(){
        const lockScreen = document.getElementById('secretLockScreen');
        const unlocked = document.getElementById('secretUnlocked');
        const pinInput = document.getElementById('secretPinInput');
        if(lockScreen) lockScreen.style.display='block';
        if(unlocked) unlocked.style.display='none';
        if(pinInput) pinInput.value='';
        openModal('secretModal');
    }
    async function unlockSecret(){
        const pinInput = document.getElementById('secretPinInput');
        const noteInput = document.getElementById('secretNoteInput');
        if(!pinInput) return showToast('Secret unlock unavailable.', 'error');
        const entered=pinInput.value;
        const stored=localStorage.getItem('secretPinHash');
        if(!stored){showToast('Set a PIN first!','error');return}
        const hash=await sha256(entered);
        if(hash===stored){
            const lockScreen = document.getElementById('secretLockScreen');
            const unlocked = document.getElementById('secretUnlocked');
            if(lockScreen) lockScreen.style.display='none';
            if(unlocked) unlocked.style.display='block';
            if(noteInput) noteInput.value=localStorage.getItem('secretNote')||'';
        }else{
            showToast('Wrong PIN!','error');
            pinInput.value='';
            hapticFeedback('medium');
        }
    }
    async function setupSecretPin(){
        const pin=prompt('Enter a new 4-digit PIN:');
        if(!pin)return;
        if(!/^\d{4}$/.test(pin)){showToast('Use exactly 4 digits!','error');return}
        const hash=await sha256(pin);
        localStorage.setItem('secretPinHash',hash);
        localStorage.removeItem('secretPin'); // remove old unhashed PIN if exists
        showToast('PIN set securely!','success');
    }
    function saveSecretNote(){
        const noteInput = document.getElementById('secretNoteInput');
        if(!noteInput) return showToast('Secret note unavailable.', 'error');
        localStorage.setItem('secretNote',noteInput.value);
        showToast('Saved 🔒','success');
        lockSecret();
    }
    function lockSecret(){
        const lockScreen = document.getElementById('secretLockScreen');
        const unlocked = document.getElementById('secretUnlocked');
        const noteInput = document.getElementById('secretNoteInput');
        const pinInput = document.getElementById('secretPinInput');
        if(lockScreen) lockScreen.style.display='block';
        if(unlocked) unlocked.style.display='none';
        if(noteInput) noteInput.value='';
        if(pinInput) pinInput.value='';
    }

