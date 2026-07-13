<?php

include_once("../connections/connection.php");

		$d = date('d-m-y');
		
		$studid = $_POST['studid'];
	// get school details 
	/*$sch_query = mysql_query("SELECT * from schoolinfo.school_data");
	$sch_result = mysql_fetch_assoc($sch_query);*/
	
	$stff_qu = mysql_query ("SELECT  t1.regno, concat(t1.title, ' ', t1.fname, ' ',IFNULL(t1.mname, ' ') , ' ', t1.lname) as num, t3.admission_no, t2.hname,
			t1.guardian_address, t1.guardian_name, t1.academic_year, t4.class as cld
			from schoolinfo.student_tb as t1
			left JOIN schoolinfo.house_tb as t2 on t2.houseid = t1.houseid
			left JOIN schoolinfo.admission as t3 on t3.regno = t1.regno
			left JOIN schoolinfo.class as t4 on t4.cid = t1.class
			WHERE t1.studid = '$studid'") or die(mysql_error());
			
			$st_st = mysql_fetch_array($stff_qu);
			
				
			
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>adm letter</title>
<style type="text/css">
.st {
	font-weight: bold;
	font-size: 22px;
	text-align: left;
	color: #006;
}
.ft{
	color:#FFF;
	font-weight:bold;
	font-family:"Times New Roman", Times, serif;
	font-size:12px;
}
.bhed {
	font-size: 12px;
}
.bhed {
	font-family: "Times New Roman", Times, serif;
}
.ad {
	text-align: center;
	font-weight: bold;
	font-size: 14px;
	font-family: "Times New Roman", Times, serif;
	text-decoration:underline;
}
.bod {
	font-family: "Times New Roman", Times, serif;
	font-size: 14px;
	
	
}

</style>
</head>

<body>

<table width="98%" border="0" cellpadding="0" cellspacing="0">
<tr >
		<td colspan="4" align="center">  <h1 >JASIKAN ST. FRANCIS' COMPLEX SCHOOL </h1></td>
</tr>
  <tr>
    <th colspan="2" align="center" style="font-size:12px; text-decoration:underline" scope="col"> ADDRESS</th>
    <th width="15%" rowspan="6" align="center" valign="middle" class="st" scope="col" > <img src="../image/Jasikan Logo Logo 2.JPG" alt="school logo" height="90" width="80" /></th>
    <th align="right" style="font-size:12px; text-decoration:underline"  scope="col">CONTACT</th>
  </tr>
  <tr>
    <td colspan="2" align="left" scope="col" style="font-size:12px">P. O. BOX 136</td>
  <td align="right" style="font-size:14px; "><span class="bhed">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>Tel</strong>:0242911808, 0246504604</span></td>
  </tr>
  <tr>
    <td colspan="2" align="left" scope="col" style="font-size:12px">JASIKAN</td>
    <td width="42%" align="right"><span class="bhed">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>E-mail</strong>: jasikanstfrancis@yahoo.com</span></td>
  </tr>
  <tr>
    <td colspan="2" align="left" scope="col" style="font-size:12px">&nbsp;</td>
    <td align="right"><span class="bhed">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;.</span></td>
  </tr>
  <tr>
    <td colspan="2" align="left" scope="col" style="font-size:12px">&nbsp;</td>
    <td><span class="bhed">&nbsp;</span></td>
  </tr>
  <tr>
    <th colspan="2" align="right" scope="col">&nbsp;</th>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="3">&nbsp;</td>
  </tr>
  <tr align="center">
    <td colspan="3">Our Ref.: .. JSF/11/0051 
    &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
    Your Ref.: ..........</td>
    <td>Date: <?php  echo $d;?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="3">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4">Dear <?php  echo  " ". $st_st['guardian_name'] ; ?>,</td>
  </tr>
  <tr>
    <td width="24%">&nbsp;</td>
    <td colspan="3">&nbsp;</td>
  </tr>
  <tr class="st">
    <td colspan="4" align="center" style="text-decoration:underline" >LETTER OF ADMISSION </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"></td>
  </tr>
</table>

<div class="bod" style="font-family:'Times New Roman', Times, serif; font-size:20px">  
  Congratulations, we are pleased to offer your ward;
<strong><?php  echo  " ". $st_st['num'] . " " ; ?> </strong> <br />
    admission to the above mentioned school commencing  
    <strong > <?php  echo " ".$d." ";?></strong> of the<br/>
   <strong><?php  echo  " ". $st_st['academic_year'] . " " ; ?> </strong>
    Academic Year.
  <br /><br />
  The admission number <strong> <?php  echo  " ". $st_st['admission_no']. " "; ?> </strong> and student ID
  <strong>  <?php  echo  " ". $st_st['regno']. " "; ?>  </strong> should be quoted 
  on all official documents.
    Your ward has  
    been assigned to<strong> JHS 1</strong>class    
  and will be affiliated to <strong> <?php  echo  " ". $st_st['hname'] . " " ; ?>. </strong>   
  <p><br />He /she is expected to respect  and obey all rules and regulations in the school to ensure effective    
  teaching and learning. <br /> <br />
    Your maximum co-operation and commitment as a parent/guardian is highly anticipated.  <br/>
  Fialure to attend termly PTA meetings will atract a defaulting fee of GH¢ 5.00 per term. <br /> <br />
    Congratulations once again. Thank you.  <br/><br/><br/><br/>
    Yours faithful, <br/><br/><br/>
    ......................................<br />
  Headmaster</p>
</div>  
   
<br style="page-break-after:always" />


<?php

		$result = "SELECT studid,regno, lname, mname, fname, doa, dob, t1.sex, t1.class as class, 
				academic_year, guardian_name, guardian_address, phone, mobile, last_school, roomno, 
				email,home_town, daystatus, t2.nation_name, t3.hname, t4.region, t1.religion, t6.class as cd, 
				t8.occname, t9.edname, father, mother, residence, houseno from schoolinfo.student_tb as t1
				left JOIN schoolinfo.nation as t2 on t2.nationid = t1.nationid
				left JOIN schoolinfo.house_tb as t3 on t3.houseid = t1.houseid
				left JOIN schoolinfo.region as t4 on t4.regionid = t1.regionid
				left JOIN schoolinfo.class as t6 on t6.cid = t1.class
				
				left JOIN schoolinfo.occupation as t8 on t8.occupation = t1.occupation
				left JOIN schoolinfo.education as t9 on t9.education = t1.education
				where t1.studid ='$studid'";
		$query = mysql_query($result);
		$row = mysql_fetch_array($query);

?>
<table width="98%" border="0" cellpadding="0" cellspacing="0">
  <tr>
    <th width="19%" rowspan="6" align="right" scope="col"><img src="../image/Jasikan Logo Logo 2.JPG" alt="school logo" height="90" width="80" /></th>
    <th colspan="3" class="st" scope="col">JASIKAN ST. FRANCIS' COMPLEX SCHOOL</th>
  </tr>
  <tr>
  <td colspan="3" style="font-size:14px; ">&nbsp;</td>
  </tr>
  <tr>
    <td width="34%"><span class="bhed">P. O. BOX 136</span></td>
    <td colspan="2"><span class="bhed">Tel:  0242911808, 0246504604</span></td>
  </tr>
  <tr>
    <td><span class="bhed">JASIKAN</span></td>
    <td colspan="2"><span class="bhed">&nbsp;</span></td>
  </tr>
  <tr>
    <td><span class="bhed"></span></td>
    <td colspan="2"><span class="bhed">&nbsp;E-mail: jasikanstfrancis@yahoo.com</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="3">&nbsp;</td>
  </tr>
  <tr class="ft">
    <td bgcolor="#000066">&nbsp;</td>
    <td bgcolor="#000066"> Student's Index Number:  <?php  echo  " ". $st_st['regno']; ?></td>
    <td colspan="2" bgcolor="#000066">Admission No.: 2011P0204
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Academic Year:
    <?php  echo  " ". $st_st['academic_year']; ?></td>
  </tr>
  
  <tr class="ad">
    <td colspan="4">ADMISSION FORM</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td width="31%">&nbsp;</td>
    <td width="16%" rowspan="7"><img src="viewpics.php?id=<?php echo $row['studid'];?>" alt="student picture" 
                height="150" width="150" id="pics"/></td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod"><strong>Surname </strong>:</span>&nbsp;&nbsp;
    	<?php  echo $row['lname']; ?>
    </td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>First Name</strong></span> :&nbsp;&nbsp;<?php  echo $row['fname']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Other Name(s)</strong> :</span>&nbsp;&nbsp;<?php  echo $row['mname']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="4"><span class="bod"> <strong>Date of Birth</strong> :
<?php  echo $row['dob']; ?>
    
    &nbsp;&nbsp;&nbsp; &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>Gender</strong> : </span><span class="bod"><?php  echo $row['sex']; ?> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;  <strong>Religion </strong>: ..</span>.<?php  echo $row['religion']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
   <tr>
    <td colspan="4"><span class="bod"><strong>Former School</strong></span> :&nbsp;&nbsp;<?php  echo $row['last_school']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
   <tr>
    <td colspan="4"><span class="bod"><strong>Current Class</strong> :</span>&nbsp;&nbsp;PRIM1</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
   <tr>
    <td colspan="4"><span class="bod"><strong>Residence</strong> : </span>&nbsp;&nbsp;<?php  echo $row['residence']; ?> <span class="bod"> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>House No.</strong> : </span><?php  echo $row['houseno']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
   
    <td align="center" colspan="4"><span style="font-size:14px; font-weight:bold; text-decoration:underline" >GUARDIAN'S INFORMATION</span></td>
    
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><span class="bod"><strong>Guardian's Name </strong>: </span>&nbsp;&nbsp;<?php  echo $row['guardian_name']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><span class="bod"><strong>Address</strong>: </span>&nbsp;&nbsp; <?php  echo $row['guardian_address']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  
  <tr>
    <td colspan="4"><span class="bod"><strong>Mobile No. 1</strong> :
<?php  echo $row['phone']; ?> </span><span class="bod">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>Mobile No. 2</strong> :
<?php  echo $row['mobile']; ?> </span><span class="bod">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>Mobile No. 3 </strong>: ....................................</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
 
  <tr>
    <td colspan="4"><span class="bod"><strong>Occupation</strong> : </span>&nbsp;&nbsp;<?php  echo $row['occname']; ?><span class="bod">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>Highest Level of Education</strong>: </span><?php  echo $row['edname']; ?></td>
  </tr>
  
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><span class="bod"><strong>Father's Name</strong> : </span>&nbsp;&nbsp;<?php  echo $row['father']; ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><span class="bod"><strong>Mother's Name</strong> : </span>&nbsp;&nbsp;<?php  echo $row['mother']; ?></td>
  </tr>
  
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4">
      
      &nbsp;
      <br />
     
<div class="bod" style="border:dashed">  
  <h3 align="center" style="text-decoration:underline"> FOR OFFICE USE ONLY</h3>
    Date Received : ...................................................................................................................................................................................... <br/><br />
 
    Form : ....................................................................................................................................................................................................<br />
    <br /><br /><br />
    
    <div align="center"> ......................................<br />
    	Headmaster's Signature
    </div>
</div>  
   

      </td>
  </tr>
</table>
	<br style="page-break-after:always" />
<div class="bod">
  <h2 align="center" style="text-decoration:underline"> GENERAL RULES AND REGULATIONS OF THE SCHOOL</h2>
      	<ol>
        
          <em><strong>As a student of JHS Complex, I will obey all my teachers and follow all instructions and directives given by the school authorities, 		since my teachers are my second parents. </strong></em><strong></strong>
      	  <div style="font-size:16px"> 
          <li>   	      Obey all instructions and directives given by the school authorities including teachers and prefects.
   	      </li>
      	  <li>   	      Conduct yourself in a courteous and appropriate manner in the school.
   	      </li>
      	  <li>   	      Always dress neatly and decently in prescribed uniforms and keep your hair short and neat.
   	      </li>
      	  <li>   	      Wrist bands and jewellery are not permitted in school except earrings worn by female students.
   	      </li>
      	  <li>   	      Be punctual and regular to school and attend all school activities.
   	      </li>
      	  <li>   	      Running away from classes or skipping lessons and examinations is highly prohibited.
   	      </li>
      	  <li>   	      Participate actively in all school activities both academic and extra curriculum activities.
   	      </li>
      	  <li>   	      Refrain from bringing electronic devices such as mobile phones, toys etc. to school unless prescribed.
   	      </li>
      	  <li>   	      Alcohol or substance and drug abuse is highly prohibited.
   	      </li>
      	  <li>   	      Teasing, fighting, quarrelling, gossiping, hurling of insult on anybody in the school is highly prohibited.
   	      </li>
      	  <li>   	      Stealing, pilfering, thievery, damaging of fellow student or school properties is highly prohibited.
   	      </li>
      	  <li>   	      Report any case of bullying, stealing, vandalism or wrongful behaviour to a teacher and not take matters in your own hands.
   	      </li>
      	  <li>   	      Observe the culture of maintenance in the school by helping to put things at their right place.
   	      </li>
      	  <li>   	      Keep the classroom and school compound clean and litter free.
   	      </li>
      	  <li>   	      Writing or drawing on the walls of the school is a punishable offense.
   	      </li>
      	  <li>   	      Help to conserve electricity and water.
   	      </li>
      	  <li>   	      Help to maintain discipline in class by avoiding noise making and observing silence hour.
   	      </li>
      	  <li>   	      Join at least one of the school clubs and contribute towards its success.
   	      </li>  </div>
      	</ol>
  <h3 style="text-decoration:underline">NOTE:</h3>
    Punishment for any of the offense include but not limited to;<br />
     Compulsory guidance and Counselling<br />
     Scrubbing, weeding etc.<br />
     Internal Suspension<br />
     Clearing of<br />
     External suspension<br />
     Probation<br />
     Signing of Bond of Good Behaviour<br />
     Expulsion<br />
    Students with good behaviour shall be rewarded at the end of the academic year.<br /> 
    <br /> 
    
    
</div>

<div class="bod">  
<h3 align="center" style="text-decoration:underline"> VIOLATION OF RULES / PUNISHMENT</h3>
   <em><strong>If I break any of the rules, I submit myself to any form of punishment to be meted out to me by the school authorities. </strong></em><br/><br />
    <strong>Name of Student</strong> :  .....
    <?php  echo  " ". $st_st['num'] . " " ; ?><br /><br />
    <strong>Signature</strong> : ..................................................................................... <strong>Date</strong> :  .............................................................................................<br />
   <strong>Name of Parent / Guardian</strong> : ....<?php  echo  " ". $st_st['guardian_name'] ; ?><br />
   <br />
  
    <strong>Signature</strong> : ..................................................................................... <strong>Date</strong> :  ..............................................................................................<br />
    <br /><br style="page-break-after:always" />

</body>

<?php
	
	mysql_close($schoolcon);
	?>	
</html>