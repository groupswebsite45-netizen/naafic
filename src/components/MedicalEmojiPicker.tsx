'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'

export interface MedicalEmojiItem {
  emoji: string
  name: string
  category: string
  keywords: string[]
}

export const MEDICAL_EMOJI_CATEGORIES: { id: string; label: string; icon: string }[] = [
  { id: 'recent', label: 'Recent', icon: '🕒' },
  { id: 'hospital', label: 'Hospital', icon: '🏥' },
  { id: 'staff', label: 'Staff & Doctors', icon: '👨‍⚕️' },
  { id: 'diagnosis', label: 'Diagnosis & Vitals', icon: '🩺' },
  { id: 'pharmacy', label: 'Pharmacy & Meds', icon: '💊' },
  { id: 'lab', label: 'Laboratory', icon: '🧪' },
  { id: 'radiology', label: 'X-Ray & Radiology', icon: '🩻' },
  { id: 'anatomy', label: 'Anatomy & Body', icon: '🫀' },
  { id: 'emergency', label: 'Emergency & Alert', icon: '🚨' },
  { id: 'patient', label: 'Inpatient & Care', icon: '🛏️' },
  { id: 'admin', label: 'Records & Notes', icon: '📋' },
  { id: 'status', label: 'Status & Triage', icon: '🟢' },
  { id: 'general', label: 'General / Smileys', icon: '😀' }
]

export const MEDICAL_EMOJIS: MedicalEmojiItem[] = [
  // 🏥 1. Hospital & Healthcare
  { emoji: '🏥', name: 'Hospital', category: 'hospital', keywords: ['hospital', 'clinic', 'center', 'building', 'health'] },
  { emoji: '🏨', name: 'Healthcare Facility', category: 'hospital', keywords: ['hotel', 'facility', 'ward', 'building'] },
  { emoji: '⚕️', name: 'Medical Symbol', category: 'hospital', keywords: ['caduceus', 'health', 'doctor', 'medicine', 'symbol'] },
  { emoji: '🩺', name: 'Stethoscope', category: 'hospital', keywords: ['stethoscope', 'doctor', 'examination', 'checkup', 'heart'] },
  { emoji: '🧑‍⚕️', name: 'Healthcare Worker', category: 'hospital', keywords: ['healthcare', 'worker', 'professional', 'staff'] },
  { emoji: '🚑', name: 'Ambulance', category: 'hospital', keywords: ['ambulance', 'emergency', 'transport', 'vehicle', 'urgent'] },
  { emoji: '🛏️', name: 'Hospital Bed', category: 'hospital', keywords: ['bed', 'inpatient', 'admission', 'ward', 'patient'] },
  { emoji: '🦽', name: 'Manual Wheelchair', category: 'hospital', keywords: ['wheelchair', 'mobility', 'disability', 'patient'] },
  { emoji: '🦼', name: 'Motorized Wheelchair', category: 'hospital', keywords: ['electric', 'wheelchair', 'mobility', 'transport'] },
  { emoji: '🦯', name: 'White Cane', category: 'hospital', keywords: ['cane', 'blind', 'assistive', 'mobility'] },
  { emoji: '♿', name: 'Wheelchair Symbol', category: 'hospital', keywords: ['accessible', 'handicap', 'disabled', 'wheelchair'] },
  { emoji: '🩼', name: 'Crutch', category: 'hospital', keywords: ['crutch', 'fracture', 'orthopedic', 'support', 'injury'] },
  { emoji: '🏢', name: 'Medical Department', category: 'hospital', keywords: ['department', 'office', 'admin', 'clinic'] },

  // 👨‍⚕️ 2. Doctors, Nurses & Staff
  { emoji: '👨‍⚕️', name: 'Male Doctor', category: 'staff', keywords: ['doctor', 'physician', 'specialist', 'surgeon', 'male'] },
  { emoji: '👩‍⚕️', name: 'Female Doctor', category: 'staff', keywords: ['doctor', 'physician', 'specialist', 'surgeon', 'female'] },
  { emoji: '🧑‍⚕️', name: 'Medical Professional', category: 'staff', keywords: ['doctor', 'nurse', 'practitioner', 'staff'] },
  { emoji: '👨‍🔬', name: 'Male Lab Scientist', category: 'staff', keywords: ['scientist', 'chemist', 'lab', 'technician', 'male'] },
  { emoji: '👩‍🔬', name: 'Female Lab Scientist', category: 'staff', keywords: ['scientist', 'chemist', 'lab', 'technician', 'female'] },
  { emoji: '🧑‍🔬', name: 'Lab Scientist', category: 'staff', keywords: ['scientist', 'chemist', 'lab', 'technician'] },
  { emoji: '🧑‍💼', name: 'Hospital Administrator', category: 'staff', keywords: ['admin', 'manager', 'coordinator', 'reception'] },
  { emoji: '👩‍💼', name: 'Female Receptionist / Admin', category: 'staff', keywords: ['receptionist', 'admin', 'secretary', 'frontdesk'] },
  { emoji: '👨‍💼', name: 'Male Receptionist / Admin', category: 'staff', keywords: ['receptionist', 'admin', 'coordinator', 'frontdesk'] },
  { emoji: '👮‍♂️', name: 'Hospital Security', category: 'staff', keywords: ['security', 'guard', 'protection', 'officer'] },
  { emoji: '🤝', name: 'Staff Handover', category: 'staff', keywords: ['handover', 'collaboration', 'agreement', 'shift'] },
  { emoji: '🤰', name: 'Pregnant Patient', category: 'staff', keywords: ['pregnancy', 'maternity', 'obstetrics', 'gynecology', 'labor'] },
  { emoji: '🤱', name: 'Postpartum Mother', category: 'staff', keywords: ['breastfeeding', 'pediatric', 'neonatal', 'baby'] },
  { emoji: '👶', name: 'Newborn / Infant', category: 'staff', keywords: ['baby', 'infant', 'pediatrics', 'neonatal', 'nicu'] },

  // 🩺 3. Examination, Vitals & Diagnosis
  { emoji: '🩺', name: 'Auscultation / Checkup', category: 'diagnosis', keywords: ['stethoscope', 'exam', 'listen', 'breath', 'heart'] },
  { emoji: '🌡️', name: 'Thermometer / Temperature', category: 'diagnosis', keywords: ['thermometer', 'fever', 'temperature', 'vital', 'pyrexia'] },
  { emoji: '📈', name: 'Vital Signs Monitor', category: 'diagnosis', keywords: ['ecg', 'ekg', 'chart', 'monitor', 'vitals', 'telemetry'] },
  { emoji: '💓', name: 'Heart Rate / Pulse', category: 'diagnosis', keywords: ['pulse', 'heartbeat', 'bpm', 'tachycardia', 'rhythm'] },
  { emoji: '🤒', name: 'Febrile / Feverish', category: 'diagnosis', keywords: ['fever', 'sick', 'ill', 'temperature', 'thermometer'] },
  { emoji: '🤕', name: 'Trauma / Bandaged Head', category: 'diagnosis', keywords: ['head injury', 'trauma', 'concussion', 'bandage', 'wound'] },
  { emoji: '🤢', name: 'Nauseated', category: 'diagnosis', keywords: ['nausea', 'vomiting', 'emesis', 'gastro', 'sick'] },
  { emoji: '🤮', name: 'Emesis / Vomiting', category: 'diagnosis', keywords: ['vomit', 'emesis', 'sick', 'stomach'] },
  { emoji: '🤧', name: 'Sneezing / Respiratory', category: 'diagnosis', keywords: ['sneeze', 'flu', 'cough', 'allergy', 'respiratory'] },
  { emoji: '😷', name: 'Surgical Mask / Infection Control', category: 'diagnosis', keywords: ['mask', 'ppe', 'covid', 'isolation', 'sterile'] },
  { emoji: '😵', name: 'Dizziness / Syncope', category: 'diagnosis', keywords: ['dizzy', 'faint', 'syncope', 'vertigo', 'loss of consciousness'] },
  { emoji: '😵‍💫', name: 'Disorientation', category: 'diagnosis', keywords: ['disoriented', 'altered mental status', 'confusion'] },
  { emoji: '👁️', name: 'Ophthalmology Exam', category: 'diagnosis', keywords: ['eye', 'vision', 'pupils', 'ophthalmology', 'visual'] },
  { emoji: '👂', name: 'ENT Ear Exam', category: 'diagnosis', keywords: ['ear', 'hearing', 'ent', 'otoscopy', 'audiology'] },
  { emoji: '👃', name: 'ENT Nose Exam', category: 'diagnosis', keywords: ['nose', 'nasal', 'ent', 'rhinitis', 'sinus'] },
  { emoji: '👅', name: 'Oral / Throat Exam', category: 'diagnosis', keywords: ['tongue', 'throat', 'pharyngitis', 'oral'] },

  // 💊 4. Pharmacy & Medicine
  { emoji: '💊', name: 'Medicine Pill / Capsule', category: 'pharmacy', keywords: ['pill', 'medication', 'capsule', 'drug', 'pharmacy', 'rx'] },
  { emoji: '💉', name: 'Syringe / Injection', category: 'pharmacy', keywords: ['syringe', 'injection', 'iv', 'im', 'vaccine', 'dose'] },
  { emoji: '🩹', name: 'Adhesive Bandage', category: 'pharmacy', keywords: ['bandage', 'plaster', 'wound', 'dressing', 'first aid'] },
  { emoji: '🧴', name: 'Lotion / Topical Cream', category: 'pharmacy', keywords: ['ointment', 'cream', 'topical', 'dermatology', 'bottle'] },
  { emoji: '🧪', name: 'Liquid Suspension / Syrup', category: 'pharmacy', keywords: ['syrup', 'liquid', 'suspension', 'dose'] },
  { emoji: '🩸', name: 'Blood Product / Infusion', category: 'pharmacy', keywords: ['blood', 'transfusion', 'prbc', 'plasma', 'infusion'] },
  { emoji: '🧊', name: 'Cold Compress / Ice Pack', category: 'pharmacy', keywords: ['ice', 'cold', 'cryo', 'swelling', 'inflammation'] },
  { emoji: '🌿', name: 'Herbal / Phytotherapy', category: 'pharmacy', keywords: ['natural', 'herbal', 'supplement', 'plant'] },
  { emoji: '💧', name: 'Eye / Ear Drops', category: 'pharmacy', keywords: ['drops', 'liquid', 'saline', 'ophthalmic'] },
  { emoji: '📦', name: 'Medication Package / Depot', category: 'pharmacy', keywords: ['box', 'supply', 'stock', 'inventory', 'pharmacy'] },
  { emoji: '🏷️', name: 'Prescription Label', category: 'pharmacy', keywords: ['label', 'tag', 'directions', 'instructions', 'sig'] },
  { emoji: '🥣', name: 'Pestle & Mortar', category: 'pharmacy', keywords: ['compounding', 'pharmacy', 'preparation', 'dispense'] },

  // 🧪 5. Laboratory & Diagnostics
  { emoji: '🧪', name: 'Test Tube / Sample', category: 'lab', keywords: ['test tube', 'sample', 'specimen', 'lab', 'reagent'] },
  { emoji: '🧫', name: 'Petri Dish / Culture', category: 'lab', keywords: ['culture', 'bacteria', 'microbiology', 'petri dish'] },
  { emoji: '🧬', name: 'DNA / Genetics', category: 'lab', keywords: ['dna', 'genetics', 'chromosome', 'biotech', 'pcr'] },
  { emoji: '🩸', name: 'Blood Specimen', category: 'lab', keywords: ['blood', 'fbc', 'cbc', 'lipid', 'phlebotomy', 'serology'] },
  { emoji: '🔬', name: 'Microscope', category: 'lab', keywords: ['microscope', 'pathology', 'histology', 'analysis', 'smear'] },
  { emoji: '⚗️', name: 'Biochemistry Analyzer', category: 'lab', keywords: ['analyzer', 'chemistry', 'electrolytes', 'biochem'] },
  { emoji: '🥽', name: 'Safety Goggles (PPE)', category: 'lab', keywords: ['goggles', 'ppe', 'safety', 'protection', 'eyes'] },
  { emoji: '🥼', name: 'Lab Coat', category: 'lab', keywords: ['coat', 'white coat', 'uniform', 'lab', 'doctor'] },
  { emoji: '🧤', name: 'Examination Gloves', category: 'lab', keywords: ['gloves', 'sterile', 'latex', 'nitrile', 'ppe'] },
  { emoji: '☣️', name: 'Biohazard Warning', category: 'lab', keywords: ['biohazard', 'infectious', 'danger', 'contaminated'] },
  { emoji: '☢️', name: 'Radiation Hazard', category: 'lab', keywords: ['radiation', 'nuclear', 'hazard', 'safety'] },
  { emoji: '📊', name: 'Lab Assay Report', category: 'lab', keywords: ['chart', 'report', 'results', 'data', 'values'] },

  // 🩻 6. X-Ray & Radiology
  { emoji: '🩻', name: 'X-Ray Radiograph', category: 'radiology', keywords: ['xray', 'radiology', 'radiograph', 'bones', 'chest', 'scan'] },
  { emoji: '🧠', name: 'Brain CT / MRI', category: 'radiology', keywords: ['brain', 'neuro', 'head', 'ct scan', 'mri', 'stroke'] },
  { emoji: '🦴', name: 'Bone / Skeletal', category: 'radiology', keywords: ['bone', 'skeletal', 'fracture', 'orthopedic', 'spine'] },
  { emoji: '🦷', name: 'Dental OPG / Tooth', category: 'radiology', keywords: ['tooth', 'dental', 'orthodontics', 'opg'] },
  { emoji: '📷', name: 'Imaging Capture', category: 'radiology', keywords: ['camera', 'capture', 'image', 'photo', 'series'] },
  { emoji: '🖥️', name: 'PACS Viewer Station', category: 'radiology', keywords: ['pacs', 'dicom', 'workstation', 'monitor', 'viewer'] },
  { emoji: '🖨️', name: 'Formal Radiology Printout', category: 'radiology', keywords: ['print', 'report', 'document', 'hardcopy'] },
  { emoji: '📡', name: 'Ultrasound Probe / Sonar', category: 'radiology', keywords: ['ultrasound', 'sonar', 'echo', 'probe', 'doppler'] },
  { emoji: '🧲', name: 'MRI Magnetic Field', category: 'radiology', keywords: ['mri', 'magnet', 'resonance', 'scanner'] },
  { emoji: '💡', name: 'Illuminator / Viewbox', category: 'radiology', keywords: ['light', 'viewbox', 'film', 'illuminator'] },
  { emoji: '🔍', name: 'Scan Finding Zoom', category: 'radiology', keywords: ['search', 'inspect', 'zoom', 'lesion', 'finding'] },

  // ❤️ 7. Anatomy, Organs & Body
  { emoji: '🫀', name: 'Anatomical Heart', category: 'anatomy', keywords: ['heart', 'cardiac', 'cardiology', 'myocardium', 'organ'] },
  { emoji: '🫁', name: 'Lungs / Pulmonary', category: 'anatomy', keywords: ['lungs', 'pulmonary', 'respiratory', 'breathing', 'pneumonia'] },
  { emoji: '🧠', name: 'Brain / Nervous System', category: 'anatomy', keywords: ['brain', 'neuro', 'cerebrum', 'cns', 'mind'] },
  { emoji: '👁️', name: 'Eye / Vision', category: 'anatomy', keywords: ['eye', 'ocular', 'vision', 'retina', 'cornea'] },
  { emoji: '👂', name: 'Ear / Auditory', category: 'anatomy', keywords: ['ear', 'auditory', 'hearing', 'tympanic'] },
  { emoji: '👃', name: 'Nose / Airway', category: 'anatomy', keywords: ['nose', 'nasal', 'airway', 'olfactory'] },
  { emoji: '🦷', name: 'Tooth / Dental', category: 'anatomy', keywords: ['tooth', 'dentition', 'enamel', 'molar'] },
  { emoji: '🦴', name: 'Bone / Skeleton', category: 'anatomy', keywords: ['bone', 'femur', 'vertebra', 'rib', 'cortex'] },
  { emoji: '❤️', name: 'Red Heart', category: 'anatomy', keywords: ['heart', 'love', 'cardiac', 'care', 'health'] },
  { emoji: '💖', name: 'Healthy Heart', category: 'anatomy', keywords: ['heart', 'sparkle', 'recovery', 'stable', 'healthy'] },
  { emoji: '💔', name: 'Cardiac Arrhythmia / Distress', category: 'anatomy', keywords: ['broken heart', 'infarction', 'failure', 'distress'] },
  { emoji: '🦾', name: 'Prosthetic Arm / Orthosis', category: 'anatomy', keywords: ['prosthetic', 'bionic', 'rehab', 'arm'] },
  { emoji: '🦿', name: 'Prosthetic Leg / Orthosis', category: 'anatomy', keywords: ['prosthetic', 'bionic', 'rehab', 'leg'] },
  { emoji: '🖐️', name: 'Hand / Extremity', category: 'anatomy', keywords: ['hand', 'fingers', 'wrist', 'ortho', 'palm'] },
  { emoji: '🦶', name: 'Foot / Ankle', category: 'anatomy', keywords: ['foot', 'ankle', 'podiatry', 'ortho', 'toe'] },

  // 🚨 8. Emergency, Triage & Critical Care
  { emoji: '🚨', name: 'Emergency Flasher', category: 'emergency', keywords: ['emergency', 'stat', 'code blue', 'urgent', 'siren', 'alert'] },
  { emoji: '⚠️', name: 'Warning / Caution', category: 'emergency', keywords: ['warning', 'caution', 'alert', 'hazard', 'attention'] },
  { emoji: '🆘', name: 'SOS Distress Signal', category: 'emergency', keywords: ['sos', 'help', 'emergency', 'critical', 'resuscitation'] },
  { emoji: '⚡', name: 'Defibrillator / STAT', category: 'emergency', keywords: ['lightning', 'shock', 'defib', 'aed', 'cardioversion', 'stat'] },
  { emoji: '📢', name: 'Code Broadcast', category: 'emergency', keywords: ['announcement', 'loudspeaker', 'broadcast', 'code', 'page'] },
  { emoji: '📣', name: 'Intercom Page', category: 'emergency', keywords: ['megaphone', 'page', 'intercom', 'call'] },
  { emoji: '🔔', name: 'Nurse Call Bell', category: 'emergency', keywords: ['bell', 'call', 'notification', 'alert', 'patient call'] },
  { emoji: '🔕', name: 'Mute / Quiet Ward', category: 'emergency', keywords: ['silent', 'quiet', 'icu', 'mute', 'do not disturb'] },
  { emoji: '🛑', name: 'Stop / Contraindicated', category: 'emergency', keywords: ['stop', 'contraindicated', 'allergy', 'halt', 'npo'] },
  { emoji: '⛔', name: 'Restricted Access', category: 'emergency', keywords: ['restricted', 'quarantine', 'isolation', 'no entry'] },
  { emoji: '💥', name: 'Acute Event', category: 'emergency', keywords: ['acute', 'sudden', 'burst', 'rupture', 'attack'] },
  { emoji: '🛡️', name: 'Infection Shield / Protection', category: 'emergency', keywords: ['shield', 'barrier', 'immunity', 'protection', 'defense'] },

  // 🛏️ 9. Inpatient Care & Ward Amenities
  { emoji: '🛏️', name: 'Inpatient Bed', category: 'patient', keywords: ['bed', 'ward', 'icu', 'admit', 'admission', 'discharge'] },
  { emoji: '🛌', name: 'Resting Patient', category: 'patient', keywords: ['sleep', 'bedrest', 'recovery', 'sedated', 'rest'] },
  { emoji: '🦽', name: 'Wheelchair Transfer', category: 'patient', keywords: ['wheelchair', 'transfer', 'transport', 'escort'] },
  { emoji: '🚿', name: 'Patient Shower / Hygiene', category: 'patient', keywords: ['shower', 'hygiene', 'bath', 'nursing care'] },
  { emoji: '🧼', name: 'Hand Sanitizer / Soap', category: 'patient', keywords: ['soap', 'sanitizer', 'clean', 'hygiene', 'wash hands'] },
  { emoji: '🧻', name: 'Sanitary Paper', category: 'patient', keywords: ['tissue', 'paper', 'wipe', 'sanitary'] },
  { emoji: '🪥', name: 'Oral Care Kit', category: 'patient', keywords: ['toothbrush', 'dental', 'hygiene', 'care'] },
  { emoji: '🧴', name: 'Skin Barrier Lotion', category: 'patient', keywords: ['lotion', 'cream', 'bedsore', 'skin care'] },
  { emoji: '🍽️', name: 'Inpatient Meal Diet', category: 'patient', keywords: ['meal', 'food', 'diet', 'nutrition', 'regular diet'] },
  { emoji: '🥣', name: 'Liquid Diet / Soup', category: 'patient', keywords: ['soup', 'liquid diet', 'soft diet', 'nutrition'] },
  { emoji: '🍵', name: 'Oral Fluids / Tea', category: 'patient', keywords: ['tea', 'fluids', 'hydration', 'warm drink'] },
  { emoji: '🥛', name: 'Milk / Nutritional Shake', category: 'patient', keywords: ['milk', 'ensure', 'nutrition', 'calcium'] },
  { emoji: '🧃', name: 'Diabetic Juice / Glucose', category: 'patient', keywords: ['juice', 'hypoglycemia', 'glucose', 'sugar'] },

  // 📋 10. Medical Records, Forms & Administration
  { emoji: '📋', name: 'Medical Clipboard / Chart', category: 'admin', keywords: ['clipboard', 'chart', 'record', 'orders', 'emr', 'file'] },
  { emoji: '📄', name: 'Lab / Radiology Document', category: 'admin', keywords: ['document', 'report', 'sheet', 'page', 'lab report'] },
  { emoji: '📝', name: 'Doctor Clinical Note', category: 'admin', keywords: ['memo', 'note', 'soap', 'prescription', 'write', 'entry'] },
  { emoji: '📅', name: 'Appointment Calendar', category: 'admin', keywords: ['calendar', 'date', 'appointment', 'schedule', 'follow-up'] },
  { emoji: '📆', name: 'Discharge Date', category: 'admin', keywords: ['calendar', 'schedule', 'discharge', 'admission date'] },
  { emoji: '📌', name: 'Pinned Handover Notice', category: 'admin', keywords: ['pin', 'important', 'handover', 'sticky', 'note'] },
  { emoji: '📍', name: 'Patient Location / Bed', category: 'admin', keywords: ['location', 'room', 'bed', 'ward', 'pin'] },
  { emoji: '📎', name: 'Attached Diagnostic File', category: 'admin', keywords: ['attachment', 'paperclip', 'file', 'image', 'document'] },
  { emoji: '📁', name: 'Patient Medical Folder', category: 'admin', keywords: ['folder', 'dossier', 'chart', 'records', 'archive'] },
  { emoji: '🗂️', name: 'EMR File Archive', category: 'admin', keywords: ['index', 'archive', 'records', 'database', 'system'] },
  { emoji: '🔒', name: 'HIPAA Confidential', category: 'admin', keywords: ['lock', 'private', 'confidential', 'secure', 'hipaa'] },
  { emoji: '🔑', name: 'System Access Key', category: 'admin', keywords: ['key', 'password', 'auth', 'credentials', 'access'] },
  { emoji: '📊', name: 'Clinical Census Chart', category: 'admin', keywords: ['statistics', 'analytics', 'census', 'occupancy', 'kpi'] },

  // 🟢 11. Status, Priority & Triage Indicators
  { emoji: '🟢', name: 'Normal / Stable / Routine', category: 'status', keywords: ['green', 'normal', 'stable', 'routine', 'cleared', 'ready'] },
  { emoji: '🟡', name: 'Moderate / Pending / Warning', category: 'status', keywords: ['yellow', 'amber', 'pending', 'waiting', 'moderate', 'caution'] },
  { emoji: '🔴', name: 'Critical / STAT / Emergency', category: 'status', keywords: ['red', 'critical', 'urgent', 'stat', 'emergency', 'danger'] },
  { emoji: '🔵', name: 'Information / Routine Note', category: 'status', keywords: ['blue', 'info', 'notice', 'routine', 'memo'] },
  { emoji: '⚪', name: 'Unassigned / Default', category: 'status', keywords: ['white', 'unassigned', 'blank', 'neutral'] },
  { emoji: '🟣', name: 'Specialist / Consult Flag', category: 'status', keywords: ['purple', 'specialist', 'consult', 'vip'] },
  { emoji: '✅', name: 'Completed / Approved / Verified', category: 'status', keywords: ['check', 'done', 'completed', 'approved', 'verified', 'paid'] },
  { emoji: '❌', name: 'Cancelled / Rejected / Ceased', category: 'status', keywords: ['cross', 'cancel', 'rejected', 'failed', 'ceased'] },
  { emoji: '⏳', name: 'Awaiting Results / In Progress', category: 'status', keywords: ['hourglass', 'waiting', 'pending', 'processing', 'delay'] },
  { emoji: '⌛', name: 'Time Expired / Overdue', category: 'status', keywords: ['hourglass', 'done', 'due', 'stat time'] },
  { emoji: '🕒', name: 'Scheduled Time / Dose Due', category: 'status', keywords: ['clock', 'time', 'scheduled', 'dose time', 'round'] },
  { emoji: '⏰', name: 'Medication Alarm / Shift Bell', category: 'status', keywords: ['alarm', 'reminder', 'alert', 'timer', 'shift'] },
  { emoji: '⭐', name: 'High Priority Patient', category: 'status', keywords: ['star', 'priority', 'vip', 'important', 'favorite'] },
  { emoji: '💯', name: '100% Vitals / Full Compliance', category: 'status', keywords: ['100', 'perfect', 'full', 'compliance', 'score'] },
  { emoji: '🆗', name: 'OK / Acknowledged', category: 'status', keywords: ['ok', 'ack', 'roger', 'understood', 'accepted'] },

  // 😀 12. General Smileys & Communication
  { emoji: '👍', name: 'Thumbs Up / Approved', category: 'general', keywords: ['thumbs up', 'approve', 'agree', 'yes', 'good'] },
  { emoji: '👎', name: 'Thumbs Down / Disagree', category: 'general', keywords: ['thumbs down', 'disagree', 'no', 'bad'] },
  { emoji: '🙏', name: 'Thank You / Gratitude', category: 'general', keywords: ['thanks', 'please', 'pray', 'appreciate', 'thank you'] },
  { emoji: '👏', name: 'Appreciation / Well Done', category: 'general', keywords: ['applause', 'bravo', 'good job', 'congrats'] },
  { emoji: '👋', name: 'Wave / Hello / Shift Start', category: 'general', keywords: ['wave', 'hello', 'bye', 'greeting'] },
  { emoji: '🙌', name: 'Celebration / Discharge', category: 'general', keywords: ['hands', 'celebrate', 'hurray', 'success'] },
  { emoji: '✌️', name: 'Peace / All Good', category: 'general', keywords: ['peace', 'victory', 'two', 'cool'] },
  { emoji: '👌', name: 'Perfect / Exactly Right', category: 'general', keywords: ['ok', 'perfect', 'accurate', 'right'] },
  { emoji: '😀', name: 'Grinning Face', category: 'general', keywords: ['smile', 'happy', 'grin', 'cheerful'] },
  { emoji: '😊', name: 'Smiling Face with Smiling Eyes', category: 'general', keywords: ['smile', 'happy', 'pleased', 'warm'] },
  { emoji: '🙂', name: 'Slightly Smiling Face', category: 'general', keywords: ['smile', 'calm', 'friendly'] },
  { emoji: '😉', name: 'Winking Face', category: 'general', keywords: ['wink', 'humor', 'nod'] },
  { emoji: '🧐', name: 'Investigating / Reviewing Chart', category: 'general', keywords: ['monocle', 'inspect', 'examine', 'review', 'curious'] },
  { emoji: '🤓', name: 'Detailed Research / Scientific', category: 'general', keywords: ['nerd', 'academic', 'study', 'literature'] },
  { emoji: '🫡', name: 'Salute / Order Acknowledged', category: 'general', keywords: ['salute', 'yes doctor', 'understood', 'on it'] },
  { emoji: '🤗', name: 'Comforting / Empathetic', category: 'general', keywords: ['hug', 'care', 'support', 'comfort', 'kindness'] },
  { emoji: '🤔', name: 'Thinking / Differential Diagnosis', category: 'general', keywords: ['thinking', 'consider', 'question', 'doubt'] },
  { emoji: '🤫', name: 'Quiet / Confidential', category: 'general', keywords: ['shh', 'quiet', 'secret', 'confidential'] },
  { emoji: '😴', name: 'Resting / Night Shift Off', category: 'general', keywords: ['sleeping', 'rest', 'night', 'tired'] },
  { emoji: '☕', name: 'Coffee / Break Time', category: 'general', keywords: ['coffee', 'tea', 'break', 'shift', 'drink'] }
]

interface MedicalEmojiPickerProps {
  onSelectEmoji: (emoji: string) => void
  onClose: () => void
  isOpen: boolean
}

export default function MedicalEmojiPicker({
  onSelectEmoji,
  onClose,
  isOpen
}: MedicalEmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState<string>('hospital')
  const [searchQuery, setSearchQuery] = useState('')
  const [recentEmojis, setRecentEmojis] = useState<string[]>([])
  const pickerRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // Load recent emojis from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('hms_recent_medical_emojis')
        if (stored) {
          const parsed = JSON.parse(stored)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRecentEmojis(parsed)
            setActiveCategory('recent')
          }
        }
      } catch (e) {}
    }
  }, [])

  // Auto-focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 100)
    } else {
      setSearchQuery('')
    }
  }, [isOpen])

  // Click-outside listener
  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  const handleSelect = (emoji: string) => {
    onSelectEmoji(emoji)
    // Update recents
    const updated = [emoji, ...recentEmojis.filter(e => e !== emoji)].slice(0, 18)
    setRecentEmojis(updated)
    try {
      localStorage.setItem('hms_recent_medical_emojis', JSON.stringify(updated))
    } catch (e) {}
  }

  // Filtered emojis based on search query or active category
  const filteredEmojis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q) {
      return MEDICAL_EMOJIS.filter(item =>
        item.name.toLowerCase().includes(q) ||
        item.emoji.includes(q) ||
        item.keywords.some(k => k.toLowerCase().includes(q))
      )
    }
    if (activeCategory === 'recent') {
      if (recentEmojis.length === 0) {
        return MEDICAL_EMOJIS.slice(0, 16)
      }
      return recentEmojis.map(e => {
        const found = MEDICAL_EMOJIS.find(item => item.emoji === e)
        return found || { emoji: e, name: 'Recent Emoji', category: 'recent', keywords: [] }
      })
    }
    return MEDICAL_EMOJIS.filter(item => item.category === activeCategory)
  }, [searchQuery, activeCategory, recentEmojis])

  if (!isOpen) return null

  return (
    <div
      ref={pickerRef}
      className="absolute bottom-full left-0 mb-2.5 z-50 w-[94vw] sm:w-96 max-w-[420px] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 select-none"
      style={{ filter: 'drop-shadow(0 12px 28px rgba(15, 23, 42, 0.15))' }}
    >
      {/* Header & Search */}
      <div className="p-3 bg-gradient-to-r from-blue-50/80 to-slate-50 border-b border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
            <span>🏥</span>
            <span>Hospital &amp; Medical Emojis</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 text-xs font-bold flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            ✕
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search medical emojis (e.g. xray, heart, stat)..."
            className="w-full px-3 py-1.5 pl-8 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E88E5] font-medium"
          />
          <svg className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
          </svg>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Category Navigation Pills (Horizontally Scrollable) */}
      {!searchQuery && (
        <div className="px-2 py-1.5 bg-slate-50/90 border-b border-slate-200 flex items-center gap-1 overflow-x-auto scrollbar-none">
          {MEDICAL_EMOJI_CATEGORIES.map(cat => {
            if (cat.id === 'recent' && recentEmojis.length === 0) return null
            const isActive = activeCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1 cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#1E88E5] text-white shadow-xs'
                    : 'bg-white hover:bg-slate-200/70 text-slate-600 border border-slate-200/80'
                }`}
                title={cat.label}
              >
                <span>{cat.icon}</span>
                <span className="text-[11px]">{cat.label}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Emoji Grid */}
      <div className="p-3 max-h-56 sm:max-h-64 overflow-y-auto bg-white">
        {filteredEmojis.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            <p className="text-2xl mb-1">🔍</p>
            <p className="font-semibold">No medical emojis found for &quot;{searchQuery}&quot;</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Try searching &quot;doctor&quot;, &quot;blood&quot;, &quot;pill&quot;, or &quot;alert&quot;</p>
          </div>
        ) : (
          <div className="grid grid-cols-7 sm:grid-cols-8 gap-1.5">
            {filteredEmojis.map((item, idx) => (
              <button
                key={`${item.emoji}-${idx}`}
                type="button"
                onClick={() => handleSelect(item.emoji)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl hover:bg-blue-50 text-xl flex items-center justify-center transition-all hover:scale-125 active:scale-95 cursor-pointer group relative"
                title={`${item.name} (${item.emoji})`}
              >
                <span>{item.emoji}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-semibold">
        <span>Click any emoji to insert into your message</span>
        <span className="text-[9px] text-[#1E88E5] font-black uppercase">HMS Clinical Emojis</span>
      </div>
    </div>
  )
}
