<?php
	include_once("../connections/connection.php");	
	//get variables
		$studid = $_GET['regno'];
		
		if($studid =='')
		{
			header("Location: stud_dt_edit1.php"); exit;
		}
	
		// get student details
		$get_student = mysql_query("SELECT studid,regno, title, lname, mname, fname, doa, dob, t1.sex, t6.class, t5.level,
				academic_year, guardian_name, guardian_address, phone, mobile, last_school, roomno, t1.class as cd,
				email,home_town, daystatus, t2.nation_name, t3.hname,t1.houseid, t4.region, religion, houseno, residence, t1.deptid,
				t1.father, t1.mother, t1.education, t1.regionid, t1.levelid, t1.education, t1.occupation, 
				t7.edname, t8.occname
				from schoolinfo.student_tb as t1
				left JOIN schoolinfo.nation as t2 on t2.nationid = t1.nationid
				left JOIN schoolinfo.house_tb as t3 on t3.houseid = t1.houseid
				left JOIN schoolinfo.region as t4 on t4.regionid = t1.regionid
				left JOIN schoolinfo.level as t5 on t5.levelid = t1.levelid
				left JOIN schoolinfo.class as t6 on t6.cid = t1.class
				left JOIN schoolinfo.education as t7 on t7.education = t1.education
				left JOIN schoolinfo.occupation as t8 on t8.occupation = t1.occupation
				where t1.studid ='$studid'");
	
		$row_student = mysql_fetch_array($get_student);
	// get department from department table
		/*$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '$gtlevel'");*/
		//get region
		$qu_region = mysql_query("SELECT regionid, region from schoolinfo.region");
		

	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Edit  Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>





</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		<tr>
                                        
                                        		
                                                
       
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADD STUDENT'S DETAILS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
      <form name="frm2" action="stud_dt_editconf.php" method="post">                                                     
      <tr>
       <td class="gred">Student ID.</td> <td><input type="text" name="regno" size="15" 
       value="<?php  echo $row_student['regno']; ?>" disabled="disabled" id="disabled"/>
       
       <input type="hidden" name="studid" value="<?php echo $row_student['studid']; ?>" />
       <input type="hidden" name="regno" value="<?php  echo $row_student['regno']; ?>" />
       <input type="hidden" name="level" value="<?php  echo $row_student['levelid']; ?>" />
       
         &nbsp; &nbsp;&nbsp;
        Sponsored By 
         <select name="ngo"  >
             <option value="N"> -- Select NGO --
             <?php
			 	// get level from database
				$queylevel = mysql_query("SELECT name, ngoid from schoolinfo.ngo_tb");
		  while($rowdept = mysql_fetch_array($queylevel))
		  {
		 ?>
             <option value="<?php  echo $rowdept['ngoid'];?>"> <?php  echo $rowdept['name'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="viewpics.php?id=<?php echo $row_student['studid'];?>" alt="student picture" 
                height="150" width="150" id="pics"/></td></tr>
          
        <tr>
      <td class="gred"> Title</td>
      	<td >
        <select name="title">
        	<option value="<?php  echo $row_student['title']; ?>"> <?php  echo $row_student['title']; ?> </option>
        	<option value="Mr"> Mr. </option>
            <option value="Miss" > Miss. </option>
            <option value="Ms" > Ms</option>
        </select>
        </td>
      </tr>                                                   
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="50" value="<?php  echo $row_student['lname']; ?>" required= "required"/>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
            <input type="text" name="fname" size="50" value="<?php  echo $row_student['fname']; ?>" required= "required"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" value="<?php  echo $row_student['mname']; ?>"/>
      </td></tr>
       
       <tr>
         <td class="gred">Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" id="date" value="<?php  
		 		$dbdat = $row_student['dob'];
				$doy = substr($dbdat,0,4);
				$dom = substr($dbdat,5,2);
				$dod  = substr($dbdat,8,2);
				$ddat = $dom.'/'.$dod.'/'.$doy;
				echo $ddat;
		  
		   ?>"/>
          &nbsp;
          Religion 
          <select name="religion">
          	<option value="<?php  echo $row_student['religion']; ?>"> <?php  echo $row_student['religion']; ?></option>
          	<option value="">  Select Religion </option>
            <option value="Christian">Christian </option>
             <option value="Muslem">Muslem </option>
              <option value="Traditional">Traditional </option>
          </select>
          </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
          <input type="text" value="<?php  echo $row_student['sex']; ?>" name="sex" />
          
         </td></tr>
         
     <tr>
         <td class="gred">Admission Date</td> <td colspan="2">
          <input type="text" name="doa" id="date1" value="<?php 
		  
		  $dbdat1 = $row_student['doa'];
				$doy1 = substr($dbdat1,0,4);
				$dom1 = substr($dbdat1,5,2);
				$dod1  = substr($dbdat1,8,2);
				$ddat1 = $dom1.'/'.$dod1.'/'.$doy1;
				echo $ddat1; ?>"/>
         </td></tr>
         
  
      
         <tr>
         <td class="gred">Department</td> <td colspan="2">
        <input type="text" name="department"  required= "required" value="<?php  echo $row_student['deptid']; ?>">
             
            
        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Class 
        <select name="class" required= "required">
        	<option value=" <?php echo $row_student['cd']; ?>">  <?php echo $row_student['class']; ?> </option>
                <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class where cid !='19'
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
        </select>
         </td></tr>
         
         <tr>
         <td class="gred">Former School</td> <td colspan="2">
          <textarea rows="2" cols="40" name="fschool">
          <?php  echo $row_student['last_school']; ?>
          </textarea>
         </td></tr>
         
         <tr>
         <td class="gred">Residence</td> <td colspan="2">
          <input type="text" name="residence" size="30" value="<?php  echo $row_student['residence']; ?>" />  
           House No. <input type="text" name="hsno" size="10" value="<?php  echo $row_student['houseno']; ?>"/>
         </td></tr>
         <tr>
         <td class="gred">Pupil Lives With</td> <td colspan="2">
          <select name="lives">
          	<option value="Parents"> Both Parents</option>
            <option value="Father"> Only Father</option>
            <option value="Mother"> Only Mother</option>
            <option value="Guardian"> With Guardian</option>
            <option value="Self"> Self</option>
          </select>
         </td></tr>
      <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> 
         Additional Information 
         <hr style="color:#2A1FFF" />
         </td>
         </tr>
         <tr>
      	<td class="gred">
        Home Town
        </td>
        <td colspan="2">
        <input type="text" name="town" size="50" value="<?php echo $row_student['home_town']; ?>" /> 
        </td>
        </tr>
         <tr>
        <td class="gred">
      Nationality</td>
        <td colspan="2"><select name="nation">
          <option value="1"> Ghanaian </option>
          <option value="2"> Togolese </option>
        </select>          &nbsp;&nbsp;&nbsp;&nbsp; &nbsp;&nbsp; Region
          <select name="region">
          
            <option value="<?php  echo $row_student['regionid'];  ?>"> <?php  echo $row_student['region'];  ?> </option>
          <?php
		  	while($rw_region = mysql_fetch_array($qu_region))
			{
		  ?>
          <option value= "<?php echo $rw_region['regionid']; ?>"> <?php echo $rw_region['region']; ?></option>
          <?php
			}
		  ?>
      </select></td>
      </tr>
      
        
      <tr> 
      	<td class="gred"> Email</td>
        <td colspan="2">
        <input type="text" name="mail" size="50"  value="<?php echo $row_student['email'] ?>"/>
        </td>
      </tr>
     
      <tr> 
      	<td class="gred"> Status</td>
        <td colspan="2">
       	Boarder <input type="radio" value="Boarder" name="day" />
        Day <input type="radio" value="Day" name="day" checked="checked" />
        </td>
      </tr>
     
      <tr> 
      	<td class="gred"> House</td>
        <td colspan="2">
        <select name="house">
        	<option value="<?php echo $row_student['houseid'] ?>"> <?php echo $row_student['hname'] ?></option>
            
            <?php
				$qu_hoouse = mysql_query("SELECT houseid, hname from schoolinfo.house_tb");
				
					while($rw_house = mysql_fetch_array($qu_hoouse))
					{
			?>
           		 <option value="<?php echo $rw_house['houseid']; ?>" > <?php  echo $rw_house['hname']; ?></option>
            <?php
			
					}
			?>
            
        </select>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
        Room No. 
        <input type="text" size="7" name="room" />
        </td>
      </tr>
      <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> Parent's Information 
         <hr style="color:#2A1FFF" />
         </td>
         </tr>
      <tr>
      <td class="gred"> Guardian's Name</td>
      	<td colspan="2">
        <input type="text" name="guardian" size="50" value="<?php echo $row_student['guardian_name']; ?>" />
        </td>
      </tr>  
       <tr>
      <td class="gred"> Address</td>
      	<td colspan="2">
        <textarea  name="address" cols="40" rows="2">
        <?php echo $row_student['guardian_address']; ?>
        </textarea>
        </td>
      </tr>   <tr>
      <td class="gred"> Mobile No.1</td>
      	<td colspan="2">
        <input type="text" size="17" name="phone" value="<?php echo $row_student['phone']; ?>"/> 
         Mobile No.2 
         <input type="text" name="mobile" size="17" value="<?php echo $row_student['mobile']; ?>" />
        </td>
      </tr> 
      
      <tr>
      <td class="gred"> Occupation</td>
      	<td colspan="2">
        <select name="occupation">
        <option value="<?php echo $row_student['occupation']; ?>"> <?php echo $row_student['occname']; ?></option>
        <?php
			$qu_occ = mysql_query("SELECT * from schoolinfo.occupation");
			while($rw_occ = mysql_fetch_array($qu_occ))
			{
		?>
        <option value="<?php echo $rw_occ['occupation'];?>"> <?php echo $rw_occ['occname']; ?></option>
        <?php
			}
		?>
        </select>
        </td>
      </tr> 
       <tr>
      <td class="gred"> Educational Level</td>
      	<td colspan="2">
        <select name="educa">
        <option value="<?php echo $row_student['education']; ?>"> <?php echo $row_student['edname']; ?></option>
        <?php
			$qu_edu = mysql_query("SELECT * from schoolinfo.education");
			while($rw_edu = mysql_fetch_array($qu_edu))
			{
		?>
        <option value="<?php echo $rw_edu['education'];?>"> <?php echo $rw_edu['edname']; ?></option>
        <?php
			}
		?>
        </select>
        </td>
      </tr> 
      <tr>
      <td class="gred"> Father's Name</td>
      	<td colspan="2">
        <input type="text" name="father" size="50" value="<?php echo $row_student['father'] ?>"/>
        </td>
      </tr>  
      <tr>
      <td class="gred"> Mother's Name</td>
      	<td colspan="2">
        <input type="text" name="mother" size="50" value="<?php echo $row_student['mother'] ?>"/>
        </td>
      </tr>  
        <tr id='bgg'><td></td> <td></td> <td>
        <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
                 </form>
                                                    </table>
                                                
                                                
         
</td>

                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>