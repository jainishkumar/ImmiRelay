// Generated from rows.js by build.py.
const PR_ROW_RULES={
  'IMM 5669':[
    ['education','Institutions|Education history',{from:'From',to:'To',institution:'Full school or institution|Name of institution',location:'City, country|City and country',credential:'Credential / field'}],
    ['personal','Activities|Personal history|Activity',{from:'From',to:'To (blank = present)|To',activity:'Activity / job title|Activity|Activity or job title',organization:'Employer / school or N/A|Name of employer or school|Name of company, employer, school or facility',location:'City and country',status:'Immigration status|Status in country or territory'}],
    ['addresses','Residential addresses|Address history|Residential address|Address',{from:'From',to:'To (blank = present)|To',address:'Unit, street, city, region, postal code, country|Full address'}],
    ['org','Organizations|Membership or association with organizations',{from:'From',to:'To',name:'Name / type',location:'City/country|City and country',role:'Position / activities'}],
    ['gov','Government roles|Government positions',{from:'From',to:'To',department:'Country / department',role:'Position / activities'}],
    ['mil','Military / paramilitary|Military and paramilitary service',{from:'From',to:'To',service:'Country, branch, unit, commander, rank',details:'Reason ended / additional details'}],
  ],
  'IMM 5406':[
    ['parents','Parents|Parent',{relationship:'Relationship',name:'Full legal name|Full name',native:'Name in native script',maiden:'Birth / maiden surname|Family name at birth',dob:'Date of birth',birthplace:'Place / country of birth',marital:'Marital status / citizenship',address:'Current address (or death date/place)',email:'Email (if available)|Email address'}],
    ...[['children','All children|Child|Children'],['siblings','All siblings|Sibling|Brothers and sisters']].map(([key,group])=>[key,group,{relation:'Relationship',name:'Full legal name|Full name',native:'Name in native script',dob:'Date of birth',birthplace:'Country of birth',marital:'Marital status',address:'Current full address (or death details)',email:'Email, if available|Email address'}]),
  ],
  'IMM 5562':[
    ['travel','International trips|Trip|Travel history|Travel entry',{departure:'Departure|Departure date|Date of departure',return:'Return|Return date|Date of return',destination:'City and country|Destination (city and country)|Destination (city, country)',reason:'Purpose / transit / duration'}],
  ],
 };
