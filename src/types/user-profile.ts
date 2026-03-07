export interface UserProfile {
  personal: PersonalInfo;
  workExperience: WorkExperience[];
  education: Education[];
  skills: string[];
  languages: LanguageProficiency[];
  certifications: Certification[];
  summary: string;
  workAuthorization: WorkAuthorization;
  demographics: Demographics;
  customFields: Record<string, string>;
}

export interface PersonalInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: Address;
  linkedIn: string;
  website: string;
  github: string;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface WorkExperience {
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface Education {
  institution: string;
  degree: string;
  field: string;
  location: string;
  startDate: string;
  endDate: string;
  gpa: string;
}

export interface LanguageProficiency {
  language: string;
  proficiency: 'Native' | 'Fluent' | 'Advanced' | 'Intermediate' | 'Basic';
}

export interface Certification {
  name: string;
  issuer: string;
  date: string;
}

export interface WorkAuthorization {
  authorized: boolean;
  requireSponsorship: boolean;
  visaStatus: string;
}

export interface Demographics {
  gender: string;
  ethnicity: string;
  veteranStatus: string;
  disabilityStatus: string;
}

export function createEmptyProfile(): UserProfile {
  return {
    personal: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      address: { street: '', city: '', state: '', zipCode: '', country: '' },
      linkedIn: '',
      website: '',
      github: '',
    },
    workExperience: [],
    education: [],
    skills: [],
    languages: [],
    certifications: [],
    summary: '',
    workAuthorization: {
      authorized: false,
      requireSponsorship: false,
      visaStatus: '',
    },
    demographics: {
      gender: '',
      ethnicity: '',
      veteranStatus: '',
      disabilityStatus: '',
    },
    customFields: {},
  };
}
