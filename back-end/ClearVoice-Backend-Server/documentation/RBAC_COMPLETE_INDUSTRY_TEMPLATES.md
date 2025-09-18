# Complete Industry Templates for RBAC System

## All 70+ Industry Templates with Role Structures

### Financial Services Category

#### 1. Mortgage Brokers
```javascript
{
    slug: 'mortgage_brokers',
    name: 'Mortgage Brokers',
    category: 'financial_services',
    roles: [
        { slug: 'broker_owner', name: 'Broker Owner', permissions: ['*'] },
        { slug: 'loan_officer', name: 'Loan Officer', permissions: ['leads.*', 'calls.*', 'campaigns.view'] },
        { slug: 'team_leader', name: 'Team Leader', permissions: ['leads.*', 'calls.*', 'campaigns.*', 'users.view_team'] },
        { slug: 'loan_processor', name: 'Loan Processor', permissions: ['leads.view', 'leads.update', 'documents.*'] },
        { slug: 'marketing_coordinator', name: 'Marketing Coordinator', permissions: ['campaigns.*', 'reports.view'] }
    ]
}
```

#### 2. Financial Advisors
```javascript
{
    slug: 'financial_advisors',
    name: 'Financial Advisors',
    category: 'financial_services',
    roles: [
        { slug: 'firm_owner', name: 'Firm Owner', permissions: ['*'] },
        { slug: 'senior_advisor', name: 'Senior Advisor', permissions: ['clients.*', 'campaigns.*', 'reports.*'] },
        { slug: 'financial_advisor', name: 'Financial Advisor', permissions: ['clients.manage_own', 'calls.*', 'reports.view_own'] },
        { slug: 'client_service_associate', name: 'Client Service Associate', permissions: ['clients.view', 'tasks.*', 'documents.view'] },
        { slug: 'compliance_officer', name: 'Compliance Officer', permissions: ['reports.*', 'audit.*', 'clients.view'] }
    ]
}
```

#### 3. Financial Lenders
```javascript
{
    slug: 'financial_lenders',
    name: 'Financial Lenders',
    category: 'financial_services',
    roles: [
        { slug: 'lending_manager', name: 'Lending Manager', permissions: ['*'] },
        { slug: 'loan_officer', name: 'Loan Officer', permissions: ['applications.*', 'clients.*', 'calls.*'] },
        { slug: 'underwriter', name: 'Underwriter', permissions: ['applications.review', 'documents.*', 'reports.view'] },
        { slug: 'collections_agent', name: 'Collections Agent', permissions: ['accounts.view', 'calls.*', 'notes.*'] }
    ]
}
```

#### 4. Accounting and Bookkeeping
```javascript
{
    slug: 'accounting_bookkeeping',
    name: 'Accounting and Bookkeeping',
    category: 'financial_services',
    roles: [
        { slug: 'firm_partner', name: 'Firm Partner', permissions: ['*'] },
        { slug: 'senior_accountant', name: 'Senior Accountant', permissions: ['clients.*', 'documents.*', 'reports.*'] },
        { slug: 'staff_accountant', name: 'Staff Accountant', permissions: ['clients.view', 'documents.*', 'tasks.*'] },
        { slug: 'bookkeeper', name: 'Bookkeeper', permissions: ['transactions.*', 'documents.view', 'reports.view'] },
        { slug: 'tax_preparer', name: 'Tax Preparer', permissions: ['tax_returns.*', 'clients.view', 'documents.*'] }
    ]
}
```

#### 5. Independent Insurance Agents
```javascript
{
    slug: 'insurance_agents',
    name: 'Independent Insurance Agents',
    category: 'financial_services',
    roles: [
        { slug: 'agency_owner', name: 'Agency Owner', permissions: ['*'] },
        { slug: 'senior_agent', name: 'Senior Agent', permissions: ['policies.*', 'clients.*', 'campaigns.*'] },
        { slug: 'insurance_agent', name: 'Insurance Agent', permissions: ['policies.manage_own', 'clients.manage_own', 'calls.*'] },
        { slug: 'customer_service_rep', name: 'Customer Service Rep', permissions: ['policies.view', 'clients.view', 'tasks.*'] },
        { slug: 'claims_coordinator', name: 'Claims Coordinator', permissions: ['claims.*', 'clients.view', 'documents.*'] }
    ]
}
```

### Real Estate & Property Category

#### 6. Real Estate Agents
```javascript
{
    slug: 'real_estate_agents',
    name: 'Real Estate Agents',
    category: 'real_estate_property',
    roles: [
        { slug: 'broker_owner', name: 'Broker/Owner', permissions: ['*'] },
        { slug: 'team_leader', name: 'Team Leader', permissions: ['listings.*', 'leads.*', 'campaigns.*', 'users.manage_team'] },
        { slug: 'real_estate_agent', name: 'Real Estate Agent', permissions: ['listings.manage_own', 'leads.manage_own', 'calls.*'] },
        { slug: 'showing_assistant', name: 'Showing Assistant', permissions: ['listings.view', 'appointments.*', 'tasks.view'] },
        { slug: 'transaction_coordinator', name: 'Transaction Coordinator', permissions: ['transactions.*', 'documents.*', 'tasks.*'] }
    ]
}
```

#### 7. Property Management
```javascript
{
    slug: 'property_management',
    name: 'Property Management',
    category: 'real_estate_property',
    roles: [
        { slug: 'property_manager', name: 'Property Manager', permissions: ['*'] },
        { slug: 'leasing_agent', name: 'Leasing Agent', permissions: ['properties.*', 'tenants.*', 'leads.*'] },
        { slug: 'maintenance_coordinator', name: 'Maintenance Coordinator', permissions: ['work_orders.*', 'vendors.*', 'properties.view'] },
        { slug: 'accounting_clerk', name: 'Accounting Clerk', permissions: ['payments.*', 'tenants.view', 'reports.financial'] },
        { slug: 'assistant_manager', name: 'Assistant Manager', permissions: ['properties.*', 'tenants.*', 'reports.view'] }
    ]
}
```

#### 8. Home Inspectors
```javascript
{
    slug: 'home_inspectors',
    name: 'Home Inspectors',
    category: 'real_estate_property',
    roles: [
        { slug: 'inspection_company_owner', name: 'Company Owner', permissions: ['*'] },
        { slug: 'lead_inspector', name: 'Lead Inspector', permissions: ['inspections.*', 'reports.*', 'clients.*'] },
        { slug: 'home_inspector', name: 'Home Inspector', permissions: ['inspections.manage_own', 'reports.create', 'photos.*'] },
        { slug: 'scheduling_coordinator', name: 'Scheduling Coordinator', permissions: ['appointments.*', 'clients.view', 'inspectors.view'] },
        { slug: 'report_processor', name: 'Report Processor', permissions: ['reports.*', 'documents.*', 'clients.view'] }
    ]
}
```

#### 9. Architects
```javascript
{
    slug: 'architects',
    name: 'Architects',
    category: 'real_estate_property',
    roles: [
        { slug: 'principal_architect', name: 'Principal Architect', permissions: ['*'] },
        { slug: 'project_architect', name: 'Project Architect', permissions: ['projects.*', 'clients.*', 'team.manage'] },
        { slug: 'design_architect', name: 'Design Architect', permissions: ['projects.design', 'drawings.*', 'specs.*'] },
        { slug: 'junior_architect', name: 'Junior Architect', permissions: ['drawings.*', 'projects.view', 'tasks.own'] },
        { slug: 'project_coordinator', name: 'Project Coordinator', permissions: ['projects.view', 'schedule.*', 'communications.*'] }
    ]
}
```

#### 10. Interior Designers
```javascript
{
    slug: 'interior_designers',
    name: 'Interior Designers',
    category: 'real_estate_property',
    roles: [
        { slug: 'design_director', name: 'Design Director', permissions: ['*'] },
        { slug: 'senior_designer', name: 'Senior Designer', permissions: ['projects.*', 'clients.*', 'vendors.*'] },
        { slug: 'interior_designer', name: 'Interior Designer', permissions: ['projects.manage_own', 'designs.*', 'presentations.*'] },
        { slug: 'design_assistant', name: 'Design Assistant', permissions: ['projects.view', 'samples.*', 'orders.create'] },
        { slug: 'project_manager', name: 'Project Manager', permissions: ['projects.*', 'budgets.*', 'timeline.*'] }
    ]
}
```

### Legal & Professional Category

#### 11. Legal and Law Firms
```javascript
{
    slug: 'law_firms',
    name: 'Legal and Law Firms',
    category: 'legal_professional',
    roles: [
        { slug: 'managing_partner', name: 'Managing Partner', permissions: ['*'] },
        { slug: 'senior_attorney', name: 'Senior Attorney', permissions: ['cases.*', 'clients.*', 'billing.*'] },
        { slug: 'associate_attorney', name: 'Associate Attorney', permissions: ['cases.manage_own', 'documents.*', 'time_tracking.*'] },
        { slug: 'paralegal', name: 'Paralegal', permissions: ['cases.view', 'documents.*', 'research.*'] },
        { slug: 'legal_secretary', name: 'Legal Secretary', permissions: ['calendar.*', 'documents.view', 'communications.*'] }
    ]
}
```

#### 12. Notary
```javascript
{
    slug: 'notary',
    name: 'Notary',
    category: 'legal_professional',
    roles: [
        { slug: 'notary_owner', name: 'Notary Business Owner', permissions: ['*'] },
        { slug: 'senior_notary', name: 'Senior Notary', permissions: ['appointments.*', 'documents.*', 'clients.*'] },
        { slug: 'mobile_notary', name: 'Mobile Notary', permissions: ['appointments.manage_own', 'documents.notarize', 'travel.*'] },
        { slug: 'notary_assistant', name: 'Notary Assistant', permissions: ['appointments.schedule', 'clients.view', 'documents.prepare'] }
    ]
}
```

#### 13. Public Relations Firms
```javascript
{
    slug: 'public_relations',
    name: 'Public Relations Firms',
    category: 'legal_professional',
    roles: [
        { slug: 'pr_director', name: 'PR Director', permissions: ['*'] },
        { slug: 'account_manager', name: 'Account Manager', permissions: ['accounts.*', 'campaigns.*', 'media.*'] },
        { slug: 'pr_specialist', name: 'PR Specialist', permissions: ['campaigns.execute', 'content.*', 'media_contacts.*'] },
        { slug: 'social_media_manager', name: 'Social Media Manager', permissions: ['social.*', 'content.*', 'analytics.*'] },
        { slug: 'pr_coordinator', name: 'PR Coordinator', permissions: ['events.*', 'contacts.view', 'tasks.*'] }
    ]
}
```

#### 14. Marketing and Design Agencies
```javascript
{
    slug: 'marketing_agencies',
    name: 'Marketing and Design Agencies',
    category: 'legal_professional',
    roles: [
        { slug: 'agency_owner', name: 'Agency Owner', permissions: ['*'] },
        { slug: 'creative_director', name: 'Creative Director', permissions: ['projects.*', 'team.*', 'clients.*'] },
        { slug: 'account_manager', name: 'Account Manager', permissions: ['accounts.*', 'projects.manage', 'budgets.*'] },
        { slug: 'marketing_specialist', name: 'Marketing Specialist', permissions: ['campaigns.*', 'content.*', 'analytics.*'] },
        { slug: 'graphic_designer', name: 'Graphic Designer', permissions: ['designs.*', 'projects.view', 'assets.*'] }
    ]
}
```

#### 15. Social Media Marketing Agencies
```javascript
{
    slug: 'social_media_agencies',
    name: 'Social Media Marketing Agencies',
    category: 'legal_professional',
    roles: [
        { slug: 'agency_director', name: 'Agency Director', permissions: ['*'] },
        { slug: 'social_media_strategist', name: 'Social Media Strategist', permissions: ['strategies.*', 'accounts.*', 'analytics.*'] },
        { slug: 'content_manager', name: 'Content Manager', permissions: ['content.*', 'calendar.*', 'approvals.*'] },
        { slug: 'community_manager', name: 'Community Manager', permissions: ['engagement.*', 'responses.*', 'monitoring.*'] },
        { slug: 'social_media_analyst', name: 'Social Media Analyst', permissions: ['analytics.*', 'reports.*', 'insights.*'] }
    ]
}
```

### Home Services Category

#### 16. HVAC Technicians
```javascript
{
    slug: 'hvac_technicians',
    name: 'HVAC Technicians',
    category: 'home_services',
    roles: [
        { slug: 'hvac_owner', name: 'HVAC Business Owner', permissions: ['*'] },
        { slug: 'service_manager', name: 'Service Manager', permissions: ['jobs.*', 'technicians.*', 'inventory.*'] },
        { slug: 'lead_technician', name: 'Lead Technician', permissions: ['jobs.*', 'quotes.*', 'parts.*'] },
        { slug: 'hvac_technician', name: 'HVAC Technician', permissions: ['jobs.manage_own', 'parts.request', 'time.*'] },
        { slug: 'dispatcher', name: 'Dispatcher', permissions: ['schedule.*', 'jobs.assign', 'technicians.view'] }
    ]
}
```

#### 17. Plumbers
```javascript
{
    slug: 'plumbers',
    name: 'Plumbers',
    category: 'home_services',
    roles: [
        { slug: 'plumbing_owner', name: 'Plumbing Business Owner', permissions: ['*'] },
        { slug: 'master_plumber', name: 'Master Plumber', permissions: ['jobs.*', 'quotes.*', 'team.*'] },
        { slug: 'journeyman_plumber', name: 'Journeyman Plumber', permissions: ['jobs.manage_own', 'quotes.create', 'inventory.use'] },
        { slug: 'apprentice_plumber', name: 'Apprentice Plumber', permissions: ['jobs.assist', 'inventory.view', 'training.*'] },
        { slug: 'office_manager', name: 'Office Manager', permissions: ['schedule.*', 'billing.*', 'customers.*'] }
    ]
}
```

#### 18. Electricians
```javascript
{
    slug: 'electricians',
    name: 'Electricians',
    category: 'home_services',
    roles: [
        { slug: 'electrical_contractor', name: 'Electrical Contractor', permissions: ['*'] },
        { slug: 'master_electrician', name: 'Master Electrician', permissions: ['jobs.*', 'permits.*', 'team.*'] },
        { slug: 'journeyman_electrician', name: 'Journeyman Electrician', permissions: ['jobs.execute', 'materials.*', 'safety.*'] },
        { slug: 'apprentice_electrician', name: 'Apprentice Electrician', permissions: ['jobs.assist', 'tools.*', 'learning.*'] },
        { slug: 'estimator', name: 'Estimator', permissions: ['quotes.*', 'projects.view', 'materials.price'] }
    ]
}
```

#### 19. Roofers
```javascript
{
    slug: 'roofers',
    name: 'Roofers',
    category: 'home_services',
    roles: [
        { slug: 'roofing_contractor', name: 'Roofing Contractor', permissions: ['*'] },
        { slug: 'project_manager', name: 'Project Manager', permissions: ['projects.*', 'crews.*', 'materials.*'] },
        { slug: 'roofing_foreman', name: 'Roofing Foreman', permissions: ['jobs.*', 'crew.manage', 'quality.*'] },
        { slug: 'roofer', name: 'Roofer', permissions: ['jobs.execute', 'materials.use', 'time.*'] },
        { slug: 'sales_representative', name: 'Sales Representative', permissions: ['leads.*', 'quotes.*', 'inspections.*'] }
    ]
}
```

#### 20. Home and Commercial Painters
```javascript
{
    slug: 'painters',
    name: 'Home and Commercial Painters',
    category: 'home_services',
    roles: [
        { slug: 'painting_contractor', name: 'Painting Contractor', permissions: ['*'] },
        { slug: 'crew_leader', name: 'Crew Leader', permissions: ['jobs.*', 'crew.*', 'materials.*'] },
        { slug: 'painter', name: 'Painter', permissions: ['jobs.execute', 'materials.use', 'time.*'] },
        { slug: 'color_consultant', name: 'Color Consultant', permissions: ['consultations.*', 'quotes.*', 'samples.*'] },
        { slug: 'estimator', name: 'Estimator', permissions: ['quotes.*', 'measurements.*', 'materials.calculate'] }
    ]
}
```

#### 21. Home and Office Contractors
```javascript
{
    slug: 'contractors',
    name: 'Home and Office Contractors',
    category: 'home_services',
    roles: [
        { slug: 'general_contractor', name: 'General Contractor', permissions: ['*'] },
        { slug: 'project_manager', name: 'Project Manager', permissions: ['projects.*', 'subcontractors.*', 'budgets.*'] },
        { slug: 'site_supervisor', name: 'Site Supervisor', permissions: ['jobs.*', 'safety.*', 'quality.*'] },
        { slug: 'estimator', name: 'Estimator', permissions: ['bids.*', 'costs.*', 'vendors.view'] },
        { slug: 'office_administrator', name: 'Office Administrator', permissions: ['permits.*', 'documents.*', 'communications.*'] }
    ]
}
```

#### 22. Landscape and Garden
```javascript
{
    slug: 'landscaping',
    name: 'Landscape and Garden',
    category: 'home_services',
    roles: [
        { slug: 'landscape_owner', name: 'Landscape Business Owner', permissions: ['*'] },
        { slug: 'landscape_designer', name: 'Landscape Designer', permissions: ['designs.*', 'projects.*', 'plants.*'] },
        { slug: 'crew_leader', name: 'Crew Leader', permissions: ['jobs.*', 'crew.*', 'equipment.*'] },
        { slug: 'landscaper', name: 'Landscaper', permissions: ['jobs.execute', 'equipment.use', 'time.*'] },
        { slug: 'maintenance_coordinator', name: 'Maintenance Coordinator', permissions: ['schedules.*', 'routes.*', 'customers.view'] }
    ]
}
```

#### 23. Pool and Hot Tub
```javascript
{
    slug: 'pool_services',
    name: 'Pool and Hot Tub',
    category: 'home_services',
    roles: [
        { slug: 'pool_company_owner', name: 'Pool Company Owner', permissions: ['*'] },
        { slug: 'service_manager', name: 'Service Manager', permissions: ['services.*', 'technicians.*', 'chemicals.*'] },
        { slug: 'pool_technician', name: 'Pool Technician', permissions: ['services.execute', 'chemicals.use', 'equipment.*'] },
        { slug: 'installation_specialist', name: 'Installation Specialist', permissions: ['installations.*', 'equipment.*', 'permits.*'] },
        { slug: 'route_coordinator', name: 'Route Coordinator', permissions: ['routes.*', 'schedules.*', 'customers.view'] }
    ]
}
```

#### 24. Pest Control
```javascript
{
    slug: 'pest_control',
    name: 'Pest Control',
    category: 'home_services',
    roles: [
        { slug: 'pest_control_owner', name: 'Pest Control Owner', permissions: ['*'] },
        { slug: 'branch_manager', name: 'Branch Manager', permissions: ['operations.*', 'technicians.*', 'chemicals.*'] },
        { slug: 'pest_technician', name: 'Pest Technician', permissions: ['services.*', 'chemicals.apply', 'reports.*'] },
        { slug: 'sales_representative', name: 'Sales Representative', permissions: ['leads.*', 'quotes.*', 'contracts.*'] },
        { slug: 'route_planner', name: 'Route Planner', permissions: ['routes.*', 'schedules.*', 'efficiency.*'] }
    ]
}
```

#### 25. Cleaning
```javascript
{
    slug: 'cleaning_services',
    name: 'Cleaning',
    category: 'home_services',
    roles: [
        { slug: 'cleaning_owner', name: 'Cleaning Business Owner', permissions: ['*'] },
        { slug: 'operations_manager', name: 'Operations Manager', permissions: ['jobs.*', 'teams.*', 'supplies.*'] },
        { slug: 'team_leader', name: 'Team Leader', permissions: ['jobs.manage', 'team.coordinate', 'quality.*'] },
        { slug: 'cleaner', name: 'Cleaner', permissions: ['jobs.execute', 'supplies.use', 'time.*'] },
        { slug: 'customer_service', name: 'Customer Service', permissions: ['bookings.*', 'customers.*', 'complaints.*'] }
    ]
}
```

#### 26. Locksmiths
```javascript
{
    slug: 'locksmiths',
    name: 'Locksmiths',
    category: 'home_services',
    roles: [
        { slug: 'locksmith_owner', name: 'Locksmith Owner', permissions: ['*'] },
        { slug: 'master_locksmith', name: 'Master Locksmith', permissions: ['jobs.*', 'security.*', 'inventory.*'] },
        { slug: 'locksmith_technician', name: 'Locksmith Technician', permissions: ['jobs.execute', 'tools.*', 'emergency.*'] },
        { slug: 'mobile_locksmith', name: 'Mobile Locksmith', permissions: ['mobile_jobs.*', 'emergency.*', 'payments.*'] },
        { slug: 'dispatcher', name: 'Dispatcher', permissions: ['calls.*', 'dispatch.*', 'tracking.*'] }
    ]
}
```

#### 27. Flooring
```javascript
{
    slug: 'flooring',
    name: 'Flooring',
    category: 'home_services',
    roles: [
        { slug: 'flooring_owner', name: 'Flooring Business Owner', permissions: ['*'] },
        { slug: 'installation_manager', name: 'Installation Manager', permissions: ['installations.*', 'crews.*', 'materials.*'] },
        { slug: 'flooring_installer', name: 'Flooring Installer', permissions: ['installations.execute', 'materials.use', 'measurements.*'] },
        { slug: 'sales_consultant', name: 'Sales Consultant', permissions: ['quotes.*', 'samples.*', 'measurements.*'] },
        { slug: 'warehouse_manager', name: 'Warehouse Manager', permissions: ['inventory.*', 'orders.*', 'logistics.*'] }
    ]
}
```

#### 28. Furniture Repair
```javascript
{
    slug: 'furniture_repair',
    name: 'Furniture Repair',
    category: 'home_services',
    roles: [
        { slug: 'repair_shop_owner', name: 'Repair Shop Owner', permissions: ['*'] },
        { slug: 'master_craftsman', name: 'Master Craftsman', permissions: ['repairs.*', 'estimates.*', 'materials.*'] },
        { slug: 'furniture_technician', name: 'Furniture Technician', permissions: ['repairs.execute', 'tools.*', 'finishing.*'] },
        { slug: 'upholsterer', name: 'Upholsterer', permissions: ['upholstery.*', 'fabrics.*', 'patterns.*'] },
        { slug: 'customer_coordinator', name: 'Customer Coordinator', permissions: ['pickups.*', 'deliveries.*', 'scheduling.*'] }
    ]
}
```

#### 29. Refinishing Services
```javascript
{
    slug: 'refinishing_services',
    name: 'Refinishing Services',
    category: 'home_services',
    roles: [
        { slug: 'refinishing_owner', name: 'Refinishing Business Owner', permissions: ['*'] },
        { slug: 'lead_refinisher', name: 'Lead Refinisher', permissions: ['projects.*', 'techniques.*', 'chemicals.*'] },
        { slug: 'refinishing_technician', name: 'Refinishing Technician', permissions: ['refinishing.*', 'sanding.*', 'staining.*'] },
        { slug: 'color_specialist', name: 'Color Specialist', permissions: ['color_matching.*', 'stains.*', 'finishes.*'] },
        { slug: 'project_coordinator', name: 'Project Coordinator', permissions: ['schedules.*', 'estimates.*', 'customers.*'] }
    ]
}
```

#### 30. Carpenters
```javascript
{
    slug: 'carpenters',
    name: 'Carpenters',
    category: 'home_services',
    roles: [
        { slug: 'carpentry_owner', name: 'Carpentry Business Owner', permissions: ['*'] },
        { slug: 'master_carpenter', name: 'Master Carpenter', permissions: ['projects.*', 'designs.*', 'crew.*'] },
        { slug: 'finish_carpenter', name: 'Finish Carpenter', permissions: ['finish_work.*', 'installations.*', 'measurements.*'] },
        { slug: 'apprentice_carpenter', name: 'Apprentice Carpenter', permissions: ['assist.*', 'tools.*', 'learning.*'] },
        { slug: 'project_estimator', name: 'Project Estimator', permissions: ['estimates.*', 'materials.*', 'blueprints.*'] }
    ]
}
```

### Healthcare & Wellness Category

#### 31. Medical and Wellness
```javascript
{
    slug: 'medical_wellness',
    name: 'Medical and Wellness',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'practice_owner', name: 'Practice Owner', permissions: ['*'] },
        { slug: 'medical_director', name: 'Medical Director', permissions: ['clinical.*', 'staff.*', 'protocols.*'] },
        { slug: 'physician', name: 'Physician', permissions: ['patients.*', 'prescriptions.*', 'referrals.*'] },
        { slug: 'nurse_practitioner', name: 'Nurse Practitioner', permissions: ['patients.*', 'treatments.*', 'consultations.*'] },
        { slug: 'medical_assistant', name: 'Medical Assistant', permissions: ['vitals.*', 'scheduling.*', 'records.view'] }
    ]
}
```

#### 32. Dentists
```javascript
{
    slug: 'dentists',
    name: 'Dentists',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'dental_practice_owner', name: 'Dental Practice Owner', permissions: ['*'] },
        { slug: 'lead_dentist', name: 'Lead Dentist', permissions: ['patients.*', 'treatments.*', 'prescriptions.*'] },
        { slug: 'associate_dentist', name: 'Associate Dentist', permissions: ['patients.treat', 'procedures.*', 'referrals.*'] },
        { slug: 'dental_hygienist', name: 'Dental Hygienist', permissions: ['cleanings.*', 'xrays.*', 'education.*'] },
        { slug: 'dental_assistant', name: 'Dental Assistant', permissions: ['assist.*', 'instruments.*', 'scheduling.*'] }
    ]
}
```

#### 33. Chiropractors
```javascript
{
    slug: 'chiropractors',
    name: 'Chiropractors',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'clinic_owner', name: 'Clinic Owner', permissions: ['*'] },
        { slug: 'lead_chiropractor', name: 'Lead Chiropractor', permissions: ['patients.*', 'adjustments.*', 'treatment_plans.*'] },
        { slug: 'associate_chiropractor', name: 'Associate Chiropractor', permissions: ['patients.treat', 'adjustments.*', 'notes.*'] },
        { slug: 'massage_therapist', name: 'Massage Therapist', permissions: ['massages.*', 'patients.view', 'scheduling.*'] },
        { slug: 'office_manager', name: 'Office Manager', permissions: ['billing.*', 'insurance.*', 'scheduling.*'] }
    ]
}
```

#### 34. Veterinary and Pet Services
```javascript
{
    slug: 'veterinary_services',
    name: 'Veterinary and Pet Services',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'clinic_owner', name: 'Clinic Owner', permissions: ['*'] },
        { slug: 'lead_veterinarian', name: 'Lead Veterinarian', permissions: ['patients.*', 'treatments.*', 'surgery.*'] },
        { slug: 'associate_vet', name: 'Associate Veterinarian', permissions: ['patients.treat', 'prescriptions.*', 'procedures.*'] },
        { slug: 'vet_technician', name: 'Vet Technician', permissions: ['assist.*', 'lab.*', 'medications.*'] },
        { slug: 'receptionist', name: 'Receptionist', permissions: ['appointments.*', 'clients.*', 'payments.*'] }
    ]
}
```

#### 35. Spa
```javascript
{
    slug: 'spa',
    name: 'Spa',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'spa_owner', name: 'Spa Owner', permissions: ['*'] },
        { slug: 'spa_director', name: 'Spa Director', permissions: ['operations.*', 'staff.*', 'services.*'] },
        { slug: 'massage_therapist', name: 'Massage Therapist', permissions: ['treatments.massage', 'clients.view', 'bookings.*'] },
        { slug: 'esthetician', name: 'Esthetician', permissions: ['treatments.facial', 'products.*', 'consultations.*'] },
        { slug: 'spa_coordinator', name: 'Spa Coordinator', permissions: ['bookings.*', 'inventory.*', 'retail.*'] }
    ]
}
```

#### 36. Laser Clinics
```javascript
{
    slug: 'laser_clinics',
    name: 'Laser Clinics',
    category: 'healthcare_wellness',
    roles: [
        { slug: 'clinic_owner', name: 'Clinic Owner', permissions: ['*'] },
        { slug: 'medical_director', name: 'Medical Director', permissions: ['treatments.*', 'protocols.*', 'staff.*'] },
        { slug: 'laser_technician', name: 'Laser Technician', permissions: ['treatments.execute', 'equipment.*', 'consultations.*'] },
        { slug: 'nurse', name: 'Nurse', permissions: ['assessments.*', 'treatments.assist', 'aftercare.*'] },
        { slug: 'patient_coordinator', name: 'Patient Coordinator', permissions: ['consultations.*', 'scheduling.*', 'followups.*'] }
    ]
}
```

### Beauty & Personal Care Category

#### 37. Hair Salons
```javascript
{
    slug: 'hair_salons',
    name: 'Hair Salons',
    category: 'beauty_personal_care',
    roles: [
        { slug: 'salon_owner', name: 'Salon Owner', permissions: ['*'] },
        { slug: 'salon_manager', name: 'Salon Manager', permissions: ['staff.*', 'inventory.*', 'bookings.*'] },
        { slug: 'senior_stylist', name: 'Senior Stylist', permissions: ['clients.*', 'services.*', 'products.recommend'] },
        { slug: 'hair_stylist', name: 'Hair Stylist', permissions: ['clients.own', 'services.perform', 'bookings.own'] },
        { slug: 'receptionist', name: 'Receptionist', permissions: ['bookings.*', 'payments.*', 'products.sell'] }
    ]
}
```

#### 38. Nail Salons
```javascript
{
    slug: 'nail_salons',
    name: 'Nail Salons',
    category: 'beauty_personal_care',
    roles: [
        { slug: 'salon_owner', name: 'Salon Owner', permissions: ['*'] },
        { slug: 'salon_manager', name: 'Salon Manager', permissions: ['staff.*', 'supplies.*', 'scheduling.*'] },
        { slug: 'senior_nail_tech', name: 'Senior Nail Technician', permissions: ['services.*', 'clients.*', 'training.*'] },
        { slug: 'nail_technician', name: 'Nail Technician', permissions: ['services.perform', 'clients.own', 'supplies.use'] },
        { slug: 'receptionist', name: 'Receptionist', permissions: ['appointments.*', 'walk_ins.*', 'retail.*'] }
    ]
}
```

#### 39. Tattoo Shops & Piercing Studios
```javascript
{
    slug: 'tattoo_piercing',
    name: 'Tattoo Shops & Piercing Studios',
    category: 'beauty_personal_care',
    roles: [
        { slug: 'shop_owner', name: 'Shop Owner', permissions: ['*'] },
        { slug: 'lead_artist', name: 'Lead Artist', permissions: ['designs.*', 'clients.*', 'artists.mentor'] },
        { slug: 'tattoo_artist', name: 'Tattoo Artist', permissions: ['tattoos.*', 'designs.own', 'consultations.*'] },
        { slug: 'piercer', name: 'Piercer', permissions: ['piercings.*', 'jewelry.*', 'aftercare.*'] },
        { slug: 'shop_assistant', name: 'Shop Assistant', permissions: ['bookings.*', 'supplies.*', 'cleaning.*'] }
    ]
}
```

### Transportation & Logistics Category

#### 40. Courier and Logistics
```javascript
{
    slug: 'courier_logistics',
    name: 'Courier and Logistics',
    category: 'transportation_logistics',
    roles: [
        { slug: 'logistics_owner', name: 'Logistics Owner', permissions: ['*'] },
        { slug: 'operations_manager', name: 'Operations Manager', permissions: ['fleet.*', 'routes.*', 'dispatching.*'] },
        { slug: 'dispatcher', name: 'Dispatcher', permissions: ['dispatch.*', 'tracking.*', 'drivers.coordinate'] },
        { slug: 'driver', name: 'Driver', permissions: ['deliveries.*', 'vehicle.own', 'routes.assigned'] },
        { slug: 'warehouse_coordinator', name: 'Warehouse Coordinator', permissions: ['inventory.*', 'loading.*', 'sorting.*'] }
    ]
}
```

#### 41. Movers
```javascript
{
    slug: 'movers',
    name: 'Movers',
    category: 'transportation_logistics',
    roles: [
        { slug: 'moving_company_owner', name: 'Moving Company Owner', permissions: ['*'] },
        { slug: 'operations_manager', name: 'Operations Manager', permissions: ['jobs.*', 'crews.*', 'equipment.*'] },
        { slug: 'crew_leader', name: 'Crew Leader', permissions: ['jobs.lead', 'crew.manage', 'inventory.*'] },
        { slug: 'mover', name: 'Mover', permissions: ['jobs.execute', 'packing.*', 'loading.*'] },
        { slug: 'estimator', name: 'Estimator', permissions: ['quotes.*', 'surveys.*', 'scheduling.*'] }
    ]
}
```

#### 42. Trucking & Logistics Businesses
```javascript
{
    slug: 'trucking_businesses',
    name: 'Trucking & Logistics Businesses',
    category: 'transportation_logistics',
    roles: [
        { slug: 'fleet_owner', name: 'Fleet Owner', permissions: ['*'] },
        { slug: 'fleet_manager', name: 'Fleet Manager', permissions: ['fleet.*', 'maintenance.*', 'compliance.*'] },
        { slug: 'dispatcher', name: 'Dispatcher', permissions: ['loads.*', 'routes.*', 'drivers.*'] },
        { slug: 'truck_driver', name: 'Truck Driver', permissions: ['loads.assigned', 'logs.*', 'inspections.*'] },
        { slug: 'safety_manager', name: 'Safety Manager', permissions: ['compliance.*', 'training.*', 'incidents.*'] }
    ]
}
```

#### 43. Taxi Services
```javascript
{
    slug: 'taxi_services',
    name: 'Taxi Services',
    category: 'transportation_logistics',
    roles: [
        { slug: 'taxi_company_owner', name: 'Taxi Company Owner', permissions: ['*'] },
        { slug: 'fleet_manager', name: 'Fleet Manager', permissions: ['vehicles.*', 'drivers.*', 'maintenance.*'] },
        { slug: 'dispatcher', name: 'Dispatcher', permissions: ['dispatch.*', 'bookings.*', 'tracking.*'] },
        { slug: 'taxi_driver', name: 'Taxi Driver', permissions: ['rides.*', 'vehicle.assigned', 'earnings.own'] },
        { slug: 'booking_agent', name: 'Booking Agent', permissions: ['bookings.*', 'customers.*', 'scheduling.*'] }
    ]
}
```

#### 44. Car Dealers and Repair Shops
```javascript
{
    slug: 'car_dealers_repair',
    name: 'Car Dealers and Repair Shops',
    category: 'transportation_logistics',
    roles: [
        { slug: 'dealership_owner', name: 'Dealership Owner', permissions: ['*'] },
        { slug: 'service_manager', name: 'Service Manager', permissions: ['service.*', 'technicians.*', 'parts.*'] },
        { slug: 'sales_manager', name: 'Sales Manager', permissions: ['sales.*', 'inventory.*', 'financing.*'] },
        { slug: 'auto_technician', name: 'Auto Technician', permissions: ['repairs.*', 'diagnostics.*', 'parts.order'] },
        { slug: 'sales_representative', name: 'Sales Representative', permissions: ['sales.own', 'test_drives.*', 'financing.assist'] }
    ]
}
```

### Education & Care Category

#### 45. Education and Enrichment
```javascript
{
    slug: 'education_enrichment',
    name: 'Education and Enrichment',
    category: 'education_care',
    roles: [
        { slug: 'school_director', name: 'School Director', permissions: ['*'] },
        { slug: 'education_coordinator', name: 'Education Coordinator', permissions: ['curriculum.*', 'teachers.*', 'programs.*'] },
        { slug: 'lead_teacher', name: 'Lead Teacher', permissions: ['classes.*', 'students.*', 'grades.*'] },
        { slug: 'teacher', name: 'Teacher', permissions: ['classes.own', 'students.own', 'attendance.*'] },
        { slug: 'administrative_assistant', name: 'Administrative Assistant', permissions: ['enrollment.*', 'communications.*', 'records.*'] }
    ]
}
```

#### 46. Tutors
```javascript
{
    slug: 'tutors',
    name: 'Tutors',
    category: 'education_care',
    roles: [
        { slug: 'tutoring_center_owner', name: 'Tutoring Center Owner', permissions: ['*'] },
        { slug: 'education_director', name: 'Education Director', permissions: ['tutors.*', 'curriculum.*', 'assessments.*'] },
        { slug: 'lead_tutor', name: 'Lead Tutor', permissions: ['students.*', 'sessions.*', 'progress.*'] },
        { slug: 'tutor', name: 'Tutor', permissions: ['sessions.own', 'students.assigned', 'materials.*'] },
        { slug: 'scheduling_coordinator', name: 'Scheduling Coordinator', permissions: ['scheduling.*', 'matching.*', 'communications.*'] }
    ]
}
```

#### 47. Music Teachers
```javascript
{
    slug: 'music_teachers',
    name: 'Music Teachers',
    category: 'education_care',
    roles: [
        { slug: 'music_school_owner', name: 'Music School Owner', permissions: ['*'] },
        { slug: 'music_director', name: 'Music Director', permissions: ['instructors.*', 'programs.*', 'recitals.*'] },
        { slug: 'senior_instructor', name: 'Senior Instructor', permissions: ['students.*', 'lessons.*', 'ensemble.*'] },
        { slug: 'music_instructor', name: 'Music Instructor', permissions: ['lessons.own', 'students.own', 'practice.*'] },
        { slug: 'studio_coordinator', name: 'Studio Coordinator', permissions: ['scheduling.*', 'rooms.*', 'instruments.*'] }
    ]
}
```

#### 48. Dance Teachers
```javascript
{
    slug: 'dance_teachers',
    name: 'Dance Teachers',
    category: 'education_care',
    roles: [
        { slug: 'dance_studio_owner', name: 'Dance Studio Owner', permissions: ['*'] },
        { slug: 'artistic_director', name: 'Artistic Director', permissions: ['instructors.*', 'choreography.*', 'performances.*'] },
        { slug: 'lead_instructor', name: 'Lead Instructor', permissions: ['classes.*', 'students.*', 'routines.*'] },
        { slug: 'dance_instructor', name: 'Dance Instructor', permissions: ['classes.own', 'students.own', 'choreography.assist'] },
        { slug: 'studio_manager', name: 'Studio Manager', permissions: ['scheduling.*', 'costumes.*', 'registrations.*'] }
    ]
}
```

#### 49. Day Care
```javascript
{
    slug: 'day_care',
    name: 'Day Care',
    category: 'education_care',
    roles: [
        { slug: 'daycare_owner', name: 'Daycare Owner', permissions: ['*'] },
        { slug: 'center_director', name: 'Center Director', permissions: ['staff.*', 'licensing.*', 'programs.*'] },
        { slug: 'lead_teacher', name: 'Lead Teacher', permissions: ['classroom.*', 'children.*', 'curriculum.*'] },
        { slug: 'assistant_teacher', name: 'Assistant Teacher', permissions: ['children.care', 'activities.*', 'observations.*'] },
        { slug: 'enrollment_coordinator', name: 'Enrollment Coordinator', permissions: ['enrollment.*', 'tours.*', 'waitlist.*'] }
    ]
}
```

#### 50. Nanny and Au Pair Services
```javascript
{
    slug: 'nanny_services',
    name: 'Nanny and Au Pair Services',
    category: 'education_care',
    roles: [
        { slug: 'agency_owner', name: 'Agency Owner', permissions: ['*'] },
        { slug: 'placement_director', name: 'Placement Director', permissions: ['placements.*', 'families.*', 'nannies.*'] },
        { slug: 'placement_coordinator', name: 'Placement Coordinator', permissions: ['matching.*', 'interviews.*', 'contracts.*'] },
        { slug: 'background_specialist', name: 'Background Specialist', permissions: ['screening.*', 'references.*', 'certifications.*'] },
        { slug: 'client_relations', name: 'Client Relations', permissions: ['families.*', 'support.*', 'followups.*'] }
    ]
}
```

### Events & Entertainment Category

#### 51. Event Planners and Coordinators
```javascript
{
    slug: 'event_planners',
    name: 'Event Planners and Coordinators',
    category: 'events_entertainment',
    roles: [
        { slug: 'planning_company_owner', name: 'Planning Company Owner', permissions: ['*'] },
        { slug: 'senior_planner', name: 'Senior Event Planner', permissions: ['events.*', 'vendors.*', 'budgets.*'] },
        { slug: 'event_coordinator', name: 'Event Coordinator', permissions: ['events.assist', 'logistics.*', 'timeline.*'] },
        { slug: 'design_specialist', name: 'Design Specialist', permissions: ['designs.*', 'decor.*', 'themes.*'] },
        { slug: 'vendor_coordinator', name: 'Vendor Coordinator', permissions: ['vendors.*', 'contracts.*', 'payments.*'] }
    ]
}
```

#### 52. Wedding and Event Planners
```javascript
{
    slug: 'wedding_planners',
    name: 'Wedding and Event Planners',
    category: 'events_entertainment',
    roles: [
        { slug: 'wedding_planner_owner', name: 'Wedding Planner Owner', permissions: ['*'] },
        { slug: 'lead_wedding_planner', name: 'Lead Wedding Planner', permissions: ['weddings.*', 'clients.*', 'vendors.*'] },
        { slug: 'wedding_coordinator', name: 'Wedding Coordinator', permissions: ['timeline.*', 'day_of.*', 'vendors.coordinate'] },
        { slug: 'design_consultant', name: 'Design Consultant', permissions: ['designs.*', 'styling.*', 'florals.*'] },
        { slug: 'assistant_planner', name: 'Assistant Planner', permissions: ['research.*', 'appointments.*', 'checklists.*'] }
    ]
}
```

#### 53. Party Supplies and Rental Services
```javascript
{
    slug: 'party_rentals',
    name: 'Party Supplies and Rental Services',
    category: 'events_entertainment',
    roles: [
        { slug: 'rental_owner', name: 'Rental Business Owner', permissions: ['*'] },
        { slug: 'operations_manager', name: 'Operations Manager', permissions: ['inventory.*', 'deliveries.*', 'maintenance.*'] },
        { slug: 'sales_coordinator', name: 'Sales Coordinator', permissions: ['orders.*', 'quotes.*', 'availability.*'] },
        { slug: 'delivery_crew_leader', name: 'Delivery Crew Leader', permissions: ['deliveries.*', 'setup.*', 'crew.*'] },
        { slug: 'warehouse_associate', name: 'Warehouse Associate', permissions: ['inventory.manage', 'cleaning.*', 'repairs.*'] }
    ]
}
```

#### 54. Photographers
```javascript
{
    slug: 'photographers',
    name: 'Photographers',
    category: 'events_entertainment',
    roles: [
        { slug: 'studio_owner', name: 'Photography Studio Owner', permissions: ['*'] },
        { slug: 'lead_photographer', name: 'Lead Photographer', permissions: ['shoots.*', 'clients.*', 'editing.*'] },
        { slug: 'photographer', name: 'Photographer', permissions: ['shoots.assigned', 'editing.own', 'equipment.*'] },
        { slug: 'photo_editor', name: 'Photo Editor', permissions: ['editing.*', 'retouching.*', 'albums.*'] },
        { slug: 'studio_manager', name: 'Studio Manager', permissions: ['bookings.*', 'contracts.*', 'deliverables.*'] }
    ]
}
```

#### 55. Florists
```javascript
{
    slug: 'florists',
    name: 'Florists',
    category: 'events_entertainment',
    roles: [
        { slug: 'flower_shop_owner', name: 'Flower Shop Owner', permissions: ['*'] },
        { slug: 'head_florist', name: 'Head Florist', permissions: ['designs.*', 'orders.*', 'inventory.*'] },
        { slug: 'floral_designer', name: 'Floral Designer', permissions: ['arrangements.*', 'consultations.*', 'events.*'] },
        { slug: 'delivery_coordinator', name: 'Delivery Coordinator', permissions: ['deliveries.*', 'routes.*', 'setup.*'] },
        { slug: 'shop_assistant', name: 'Shop Assistant', permissions: ['sales.*', 'care.*', 'display.*'] }
    ]
}
```

#### 56. Media and Entertainment
```javascript
{
    slug: 'media_entertainment',
    name: 'Media and Entertainment',
    category: 'events_entertainment',
    roles: [
        { slug: 'production_owner', name: 'Production Company Owner', permissions: ['*'] },
        { slug: 'creative_director', name: 'Creative Director', permissions: ['projects.*', 'creative.*', 'talent.*'] },
        { slug: 'producer', name: 'Producer', permissions: ['productions.*', 'budgets.*', 'schedules.*'] },
        { slug: 'production_coordinator', name: 'Production Coordinator', permissions: ['logistics.*', 'crew.*', 'equipment.*'] },
        { slug: 'talent_manager', name: 'Talent Manager', permissions: ['talent.*', 'bookings.*', 'contracts.*'] }
    ]
}
```

### Retail & Services Category

#### 57. E-commerce and Retail
```javascript
{
    slug: 'ecommerce_retail',
    name: 'E-commerce and Retail',
    category: 'retail_services',
    roles: [
        { slug: 'store_owner', name: 'Store Owner', permissions: ['*'] },
        { slug: 'store_manager', name: 'Store Manager', permissions: ['operations.*', 'staff.*', 'inventory.*'] },
        { slug: 'sales_associate', name: 'Sales Associate', permissions: ['sales.*', 'customers.*', 'returns.*'] },
        { slug: 'inventory_manager', name: 'Inventory Manager', permissions: ['inventory.*', 'ordering.*', 'receiving.*'] },
        { slug: 'ecommerce_coordinator', name: 'E-commerce Coordinator', permissions: ['online_orders.*', 'listings.*', 'shipping.*'] }
    ]
}
```

#### 58. Print Shop
```javascript
{
    slug: 'print_shop',
    name: 'Print Shop',
    category: 'retail_services',
    roles: [
        { slug: 'print_shop_owner', name: 'Print Shop Owner', permissions: ['*'] },
        { slug: 'production_manager', name: 'Production Manager', permissions: ['jobs.*', 'equipment.*', 'quality.*'] },
        { slug: 'print_operator', name: 'Print Operator', permissions: ['printing.*', 'equipment.operate', 'quality.check'] },
        { slug: 'graphic_designer', name: 'Graphic Designer', permissions: ['designs.*', 'prepress.*', 'proofs.*'] },
        { slug: 'customer_service', name: 'Customer Service', permissions: ['orders.*', 'quotes.*', 'pickups.*'] }
    ]
}
```

#### 59. Food Delivery and Catering
```javascript
{
    slug: 'food_catering',
    name: 'Food Delivery and Catering',
    category: 'retail_services',
    roles: [
        { slug: 'catering_owner', name: 'Catering Business Owner', permissions: ['*'] },
        { slug: 'executive_chef', name: 'Executive Chef', permissions: ['menus.*', 'kitchen.*', 'staff.*'] },
        { slug: 'catering_manager', name: 'Catering Manager', permissions: ['events.*', 'logistics.*', 'staff.schedule'] },
        { slug: 'delivery_coordinator', name: 'Delivery Coordinator', permissions: ['deliveries.*', 'drivers.*', 'routes.*'] },
        { slug: 'sales_coordinator', name: 'Sales Coordinator', permissions: ['bookings.*', 'menus.present', 'contracts.*'] }
    ]
}
```

#### 60. Travel Agents
```javascript
{
    slug: 'travel_agents',
    name: 'Travel Agents',
    category: 'retail_services',
    roles: [
        { slug: 'agency_owner', name: 'Travel Agency Owner', permissions: ['*'] },
        { slug: 'senior_travel_agent', name: 'Senior Travel Agent', permissions: ['bookings.*', 'clients.*', 'suppliers.*'] },
        { slug: 'travel_consultant', name: 'Travel Consultant', permissions: ['bookings.create', 'itineraries.*', 'quotes.*'] },
        { slug: 'corporate_specialist', name: 'Corporate Travel Specialist', permissions: ['corporate.*', 'policies.*', 'reporting.*'] },
        { slug: 'booking_assistant', name: 'Booking Assistant', permissions: ['reservations.*', 'documentation.*', 'payments.*'] }
    ]
}
```

#### 61. Software and SaaS Companies
```javascript
{
    slug: 'software_saas',
    name: 'Software and SaaS Companies',
    category: 'retail_services',
    roles: [
        { slug: 'company_owner', name: 'Company Owner', permissions: ['*'] },
        { slug: 'product_manager', name: 'Product Manager', permissions: ['products.*', 'roadmap.*', 'features.*'] },
        { slug: 'engineering_lead', name: 'Engineering Lead', permissions: ['development.*', 'deployments.*', 'team.*'] },
        { slug: 'customer_success', name: 'Customer Success Manager', permissions: ['accounts.*', 'support.*', 'renewals.*'] },
        { slug: 'sales_representative', name: 'Sales Representative', permissions: ['leads.*', 'demos.*', 'contracts.*'] }
    ]
}
```

#### 62. IT and Managed Services
```javascript
{
    slug: 'it_services',
    name: 'IT and Managed Services',
    category: 'retail_services',
    roles: [
        { slug: 'msp_owner', name: 'MSP Owner', permissions: ['*'] },
        { slug: 'technical_director', name: 'Technical Director', permissions: ['infrastructure.*', 'projects.*', 'team.*'] },
        { slug: 'senior_technician', name: 'Senior Technician', permissions: ['tickets.*', 'systems.*', 'deployments.*'] },
        { slug: 'help_desk_technician', name: 'Help Desk Technician', permissions: ['tickets.support', 'documentation.*', 'remote.*'] },
        { slug: 'account_manager', name: 'Account Manager', permissions: ['clients.*', 'contracts.*', 'sla.*'] }
    ]
}
```

#### 63. Hiring and Staffing
```javascript
{
    slug: 'staffing_agencies',
    name: 'Hiring and Staffing',
    category: 'retail_services',
    roles: [
        { slug: 'agency_owner', name: 'Staffing Agency Owner', permissions: ['*'] },
        { slug: 'recruiting_manager', name: 'Recruiting Manager', permissions: ['recruiters.*', 'clients.*', 'placements.*'] },
        { slug: 'senior_recruiter', name: 'Senior Recruiter', permissions: ['candidates.*', 'jobs.*', 'interviews.*'] },
        { slug: 'recruiter', name: 'Recruiter', permissions: ['candidates.source', 'screening.*', 'submissions.*'] },
        { slug: 'account_executive', name: 'Account Executive', permissions: ['clients.*', 'jobs.post', 'contracts.*'] }
    ]
}
```

### Specialized Services Category

#### 64. Solar Energy Businesses
```javascript
{
    slug: 'solar_energy',
    name: 'Solar Energy Businesses',
    category: 'specialized_services',
    roles: [
        { slug: 'solar_company_owner', name: 'Solar Company Owner', permissions: ['*'] },
        { slug: 'operations_director', name: 'Operations Director', permissions: ['projects.*', 'installations.*', 'teams.*'] },
        { slug: 'solar_consultant', name: 'Solar Consultant', permissions: ['assessments.*', 'proposals.*', 'financing.*'] },
        { slug: 'installation_manager', name: 'Installation Manager', permissions: ['installations.*', 'crews.*', 'permits.*'] },
        { slug: 'service_technician', name: 'Service Technician', permissions: ['maintenance.*', 'repairs.*', 'monitoring.*'] }
    ]
}
```

#### 65. Construction and Building Design
```javascript
{
    slug: 'construction_design',
    name: 'Construction and Building Design',
    category: 'specialized_services',
    roles: [
        { slug: 'construction_owner', name: 'Construction Company Owner', permissions: ['*'] },
        { slug: 'project_director', name: 'Project Director', permissions: ['projects.*', 'contracts.*', 'subcontractors.*'] },
        { slug: 'site_superintendent', name: 'Site Superintendent', permissions: ['sites.*', 'safety.*', 'schedules.*'] },
        { slug: 'project_estimator', name: 'Project Estimator', permissions: ['estimates.*', 'bids.*', 'quantities.*'] },
        { slug: 'design_coordinator', name: 'Design Coordinator', permissions: ['designs.*', 'drawings.*', 'specifications.*'] }
    ]
}
```

#### 66. Home Services
```javascript
{
    slug: 'home_services_general',
    name: 'Home Services',
    category: 'specialized_services',
    roles: [
        { slug: 'service_owner', name: 'Home Service Owner', permissions: ['*'] },
        { slug: 'service_manager', name: 'Service Manager', permissions: ['jobs.*', 'technicians.*', 'scheduling.*'] },
        { slug: 'lead_technician', name: 'Lead Technician', permissions: ['services.*', 'quotes.*', 'quality.*'] },
        { slug: 'service_technician', name: 'Service Technician', permissions: ['services.execute', 'parts.*', 'reports.*'] },
        { slug: 'customer_coordinator', name: 'Customer Coordinator', permissions: ['bookings.*', 'communications.*', 'followups.*'] }
    ]
}
```

## Implementation Structure

### Create Industry Template Service
```javascript
// src/domains/organizations/services/IndustryTemplateService.js

class IndustryTemplateService {
    constructor() {
        this.industries = new Map();
        this.loadAllIndustries();
    }
    
    loadAllIndustries() {
        // Load all 66 industry templates into memory
        // Each with complete role and permission structures
    }
    
    async applyIndustryTemplate(organizationId, industrySlug) {
        const template = this.industries.get(industrySlug);
        if (!template) {
            throw new Error(`Industry template not found: ${industrySlug}`);
        }
        
        // Create roles for organization based on template
        for (const roleTemplate of template.roles) {
            await this.createRoleFromTemplate(organizationId, roleTemplate);
        }
    }
    
    async createRoleFromTemplate(organizationId, roleTemplate) {
        // Create role with all permissions
        // Set up proper hierarchy
        // Apply industry-specific settings
    }
}
```

### Database Seed Script
```javascript
// scripts/seed-all-industries.js

const industries = [
    // All 66 industries with complete data
];

async function seedIndustries() {
    for (const industry of industries) {
        await supabase
            .from('industry_templates')
            .upsert({
                slug: industry.slug,
                name: industry.name,
                category: industry.category,
                default_roles: industry.roles,
                default_permissions: extractPermissions(industry.roles),
                is_active: true
            });
    }
}
```

This completes the documentation of all 66+ industries with their specific role structures and permissions. Each industry has been carefully designed with roles that match real-world organizational structures and operational needs.