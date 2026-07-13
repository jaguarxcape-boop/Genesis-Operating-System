<?php
	include_once("../connections/connection.php");	
	//get variables
	$gtlevel = $_POST['level'];
	
		if($gtlevel =='')
		{
			header("Location: stud_details1.php"); exit;
		}
	
	
	
	
	// get department from department table
		$qudepart = mysql_query("SELECT deptid, dept_name from schoolinfo.department as t1
								WHERE type ='ACADEMIC' and levelid = '$gtlevel'");
		//get region
		$qu_region = mysql_query("SELECT regionid, region from schoolinfo.region");
		

	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<!--<link rel="stylesheet" type="text/css" href="../style/login_style.css" />-->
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
                                                            
      <form name="frm2" action="studentdetailsconf.php" method="post">                                                     
      <tr>
       <td class="gred">Student ID.</td> <td><input type="text" name="regno" size="15" 
       value="" disabled="disabled" id="disabled"/>
       
       <input type="hidden" name="level" value="<?php echo $gtlevel; ?>" />
       </td> <td style="color:#0C6;">**Cf</td></tr>
          
        <tr>
      <td class="gred"> Title</td>
      	<td colspan="2">
        <select name="title">
        	<option value="Mr"> Mr. </option>
            <option value="Miss" > Miss. </option>
            <option value="Ms" > Ms</option>
        </select>
        </td>
      </tr>                                                   
        <tr>
           <td class="gred">Surname</td> <td>
           <input type='text' name="surname" size="50" required= "required"/>
           </td> <td style="color:#F00;">&nbsp;</td></tr>
       <tr>
     		<td class="gred">First Name</td> <td colspan="2">
            <input type="text" name="fname" size="50" required= "required"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" />
      </td></tr>
       
       <tr>
         <td class="gred">Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" id="date" />
          &nbsp;
          Religion 
          <select name="religion">
          	<option value="">  Select Religion </option>
            <option value="Christian">Christian </option>
             <option value="Muslem">Muslem </option>
              <option value="Traditional">Traditional </option>
          </select>
          </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         Male <input type='radio' checked="checked" value="M" name="sex"/>
          Female<input type='radio' value="F"  name="sex"/>
         </td></tr>
         
     <tr>
         <td class="gred">Admission Date</td> <td colspan="2">
          <input type="text" name="doa" id="date1" />
         </td></tr>
         
       <tr><td class="gred">Academic Year</td> <td colspan="2">
      <select name="year" required= "required">
      		<option value=""> -- Year --</option>
            <option value="2010/2011" > 2010/2011 </option>
            <option value="2011/2012" > 2011/2012 </option>
            <option value="2012/2013" > 2012/2013 </option>
      </select>
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Term
       <select name="term" required= "required">
        	<option value=""> --- Select Term ---</option>
            <?php
				$termquery = mysql_query("SELECT id , term from schoolinfo.term order by id");
				while($termrow = mysql_fetch_array($termquery))
				{
			
			?>
            <option value="<?php  echo $termrow['id']; ?>"> <?php  echo $termrow['term']; ?> </option>
            
            <?php
				}
			?>
        </select>
       </td></tr>
      
         <tr>
         <td class="gred">Department</td> <td colspan="2">
        <select name="department"  required= "required">
             <option value=""> --Select Department-- </option>
             
             <?php
		  while($rowdept = mysql_fetch_array($qudepart))
		  {
		 ?>
             <option value="<?php  echo $rowdept['deptid'];?>"> <?php  echo $rowdept['dept_name'];?></option>
             
             <?php
		  }
		  
		  ?>
             </select>
        &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Class 
        <select name="class" required= "required">
        	<option value="">  Select Class </option>
                <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class where levelid ='$gtlevel'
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
          
          </textarea>
         </td></tr>
         
         <tr>
         <td class="gred">Residence</td> <td colspan="2">
          <input type="text" name="residence" size="30" />   House No. <input type="text" name="hsno" size="10"/>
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
        <input type="text" name="town" size="50" /> 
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
            <option value=""> ---- Select Region --- </option>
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
        <input type="text" name="mail" size="50" />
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
        	<option value=""> ---- Select House ----</option>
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
      <td class="gred" > Guardian's Name</td>
      	<td colspan="2">
        <input type="text" name="guardian" size="50" />
        </td>
      </tr>  
       <tr>
      <td class="gred"> Address</td>
      	<td colspan="2">
        <textarea  name="address" cols="40" rows="2">
        
        </textarea>
        </td>
      </tr>   <tr>
      <td class="gred"> Mobile No.1</td>
      	<td colspan="2">
        <input type="text" size="17" name="phone"/> 
         Mobile No.2 
         <input type="text" name="mobile" size="17" />
        </td>
      </tr> 
      
      <tr>
      <td class="gred"> Occupation</td>
      	<td colspan="2">
        <select name="occupation">
        <option value=""> --- Select Occupation ---</option>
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
        <option value=""> Select Educational Level</option>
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
        <input type="text" name="father" size="50" />
        </td>
      </tr>  
      <tr>
      <td class="gred"> Mother's Name</td>
      	<td colspan="2">
        <input type="text" name="mother" size="50" />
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