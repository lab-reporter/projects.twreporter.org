import { writable, readable, derived } from 'svelte/store';
import membersSpeechData_10 from './4.1_第10屆排行.json';
import membersIdentityData_10 from './4.1_立委身分.json';
import membersSpeechData_11 from './4.2_第11屆排行.json';
import membersIdentityData_11 from './4.2_立委身分.json';

// 保留身分資料為可寫 store，供其他元件（例如透過 membersIdentityByName）訂閱使用
export let membersIdentity = writable(membersIdentityData_11);

// 由身分名單建立姓名索引的派生 store
export const membersIdentityByName = derived(membersIdentity, ($list) =>
    new Map($list.map(member => [member.姓名, member]))
);

export function membersSpeech(term = 11) {
    const tenth = term === 10;
    membersIdentity.set(tenth ? membersIdentityData_10 : membersIdentityData_11);
    return readable(tenth ? membersSpeechData_10 : membersSpeechData_11);
}

